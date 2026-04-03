// PPT知识点提取器 - 主程序
class PPTExtractor {
    constructor() {
        this.fileInput = document.getElementById('fileInput');
        this.uploadArea = document.getElementById('uploadArea');
        this.fileInfo = document.getElementById('fileInfo');
        this.uploadSection = document.getElementById('uploadSection');
        this.loadingSection = document.getElementById('loadingSection');
        this.resultSection = document.getElementById('resultSection');
        this.progressFill = document.getElementById('progressFill');
        this.progressText = document.getElementById('progressText');
        this.pagesTabs = document.getElementById('pagesTabs');
        this.pagesContent = document.getElementById('pagesContent');
        this.summaryContent = document.getElementById('summaryContent');
        this.mindmapSection = document.getElementById('mindmapSection');
        this.mindmapContent = document.getElementById('mindmapContent');

        this.currentPPT = null;
        this.extractedData = null;

        this.initEventListeners();
    }

    initEventListeners() {
        // 拖拽上传
        this.uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.uploadArea.classList.add('drag-over');
        });

        this.uploadArea.addEventListener('dragleave', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('drag-over');
        });

        this.uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('drag-over');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFile(files[0]);
            }
        });

        // 点击上传
        this.fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleFile(e.target.files[0]);
            }
        });
    }

    handleFile(file) {
        const fileName = file.name.toLowerCase();
        if (!fileName.endsWith('.ppt') && !fileName.endsWith('.pptx')) {
            this.showToast('请上传PPT或PPTX格式文件');
            return;
        }

        this.fileInfo.style.display = 'block';
        this.fileInfo.innerHTML = `已选择: <strong>${file.name}</strong> (${this.formatFileSize(file.size)})`;
        
        this.processFile(file);
    }

    formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    async processFile(file) {
        this.uploadSection.style.display = 'none';
        this.loadingSection.style.display = 'block';
        this.resultSection.style.display = 'none';

        try {
            this.updateProgress(10, '正在读取文件...');
            
            // 读取文件为ArrayBuffer
            const arrayBuffer = await this.readFileAsArrayBuffer(file);
            
            this.updateProgress(20, '正在解压PPT...');
            
            // 使用JSZip解压
            const zip = await JSZip.loadAsync(arrayBuffer);
            
            this.updateProgress(40, '正在解析幻灯片...');
            
            // 解析pptx结构
            const slides = await this.parsePPTX(zip);
            
            this.currentPPT = {
                fileName: file.name,
                slides: slides
            };
            
            this.updateProgress(70, '正在提取知识点...');
            
            // 提取知识点
            this.extractedData = this.extractKnowledge(slides);
            
            this.updateProgress(90, '正在渲染结果...');
            
            // 渲染结果
            this.renderResults();
            
            this.updateProgress(100, '完成！');
            
            setTimeout(() => {
                this.loadingSection.style.display = 'none';
                this.resultSection.style.display = 'block';
                this.showToast('知识点提取完成！');
            }, 500);
            
        } catch (error) {
            console.error('处理失败:', error);
            this.showToast('处理失败: ' + error.message);
            this.loadingSection.style.display = 'none';
            this.uploadSection.style.display = 'block';
        }
    }

    readFileAsArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    async parsePPTX(zip) {
        const slides = [];
        
        // 读取幻灯片关系
        let presentationXml = null;
        try {
            presentationXml = await zip.file('ppt/presentation.xml').async('text');
        } catch (e) {
            throw new Error('无法找到PPT内容，文件可能已损坏');
        }

        // 解析幻灯片列表
        const slideMatches = presentationXml.match(/<p:sldId.*?r:id="(.*?)"/g) || [];
        
        for (let i = 0; i < slideMatches.length; i++) {
            this.updateProgress(40 + (i / slideMatches.length) * 20, `解析第 ${i + 1}/${slideMatches.length} 页...`);
            
            const idMatch = slideMatches[i].match(/r:id="(.*?)"/);
            if (idMatch) {
                const slidePath = `ppt/slides/slide${i + 1}.xml`;
                try {
                    const slideXml = await zip.file(slidePath).async('text');
                    const text = this.extractTextFromSlide(slideXml);
                    const images = await this.extractImagesFromSlide(zip, i + 1);
                    slides.push({
                        index: i + 1,
                        text: text,
                        images: images
                    });
                } catch (e) {
                    slides.push({
                        index: i + 1,
                        text: '',
                        images: []
                    });
                }
            }
        }
        
        return slides;
    }

    extractTextFromSlide(xml) {
        // 提取所有<a:t>标签中的文本
        const textMatches = xml.match(/<a:t>([^<]+)<\/a:t>/g) || [];
        let fullText = '';
        textMatches.forEach(match => {
            const text = match.replace(/<a:t>([^<]+)<\/a:t>/, '$1');
            fullText += text + ' ';
        });
        return fullText.trim();
    }

    async extractImagesFromSlide(zip, slideIndex) {
        // 简化处理：提取图片关系
        // 实际项目中可以进一步处理图片提取
        return [];
    }

    extractKnowledge(slides) {
        const result = {
            totalSlides: slides.length,
            slides: [],
            allKeywords: [],
            summary: ''
        };

        slides.forEach(slide => {
            if (!slide.text.trim()) {
                result.slides.push({
                    index: slide.index,
                    text: slide.text,
                    title: `第 ${slide.index} 页`,
                    titles: [],
                    corePoints: [],
                    supplementary: [],
                    keywords: []
                });
                return;
            }

            const processed = this.processText(slide.text);
            result.slides.push(processed);
            
            processed.keywords.forEach(k => {
                if (!result.allKeywords.includes(k)) {
                    result.allKeywords.push(k);
                }
            });
        });

        // 生成全局汇总
        result.summary = this.generateSummary(result);
        
        return result;
    }

    processText(text) {
        const lines = text.split(/\s+/).filter(w => w.length > 0);
        const result = {
            index: 0,
            text: text,
            titles: [],
            corePoints: [],
            supplementary: [],
            keywords: []
        };

        // 简单的NLP逻辑识别标题、核心点、补充说明

        // 识别标题：通常较短，位置靠前，关键词特征明显
        const words = text.split(/\s+/);
        if (words.length > 0) {
            // 第一句作为候选标题
            const firstPart = words.slice(0, Math.min(8, words.length)).join(' ');
            if (firstPart.length > 0 && firstPart.length < 30) {
                result.titles.push(firstPart);
            }
        }

        // 提取核心关键词
        const stopWords = ['的', '是', '在', '和', '了', '有', '可以', '我们', '一个', '这个', '就是', '因为', '所以', '但是', '而且', '如果', '就是', '进行'];
        words.forEach(word => {
            const cleanWord = word.replace(/[，。！？、；：()《》""'']/g, '');
            if (cleanWord.length > 1 && cleanWord.length < 10 && !stopWords.includes(cleanWord)) {
                if (!result.keywords.includes(cleanWord)) {
                    result.keywords.push(cleanWord);
                }
            }
        });

        // 按长度切分核心点和补充
        const sentences = text.split(/[。！？；]/).filter(s => s.trim().length > 0);
        sentences.forEach(sentence => {
            const trimmed = sentence.trim();
            if (trimmed.length < 15 && result.titles.length === 0) {
                result.titles.push(trimmed);
            } else if (trimmed.length > 5 && trimmed.length < 100) {
                // 检查是否是标题格式
                if (/^[第一二三四五六七八九十].*(章|节|课|部分).*/.test(trimmed) || 
                    /^[0-9]+\.*.*/.test(trimmed) ||
                    trimmed.length < 20) {
                    result.titles.push(trimmed);
                } else {
                    result.corePoints.push(trimmed);
                }
            } else if (trimmed.length >= 100) {
                result.supplementary.push(trimmed);
            } else if (trimmed.length > 0) {
                result.corePoints.push(trimmed);
            }
        });

        // 如果没有识别到标题，用第一句话
        if (result.titles.length === 0 && sentences.length > 0) {
            result.titles.push(sentences[0]);
        }

        result.title = result.titles[0] || `第 ${result.index} 页`;

        return result;
    }

    generateSummary(data) {
        let summary = `📖 文档总页数：${data.totalSlides} 页\n\n`;
        summary += `🎯 核心知识点汇总：\n`;
        
        data.slides.forEach((slide, idx) => {
            if (slide.corePoints.length > 0) {
                summary += `\n【第 ${slide.index} 页】${slide.title}\n`;
                slide.corePoints.forEach(point => {
                    summary += `  • ${point}\n`;
                });
            }
        });

        if (data.allKeywords.length > 0) {
            summary += `\n🔑 关键词：${data.allKeywords.slice(0, 30).join('、')}\n`;
        }

        return summary;
    }

    generateMindMap() {
        if (!this.extractedData) return;
        
        let mindmap = '';
        const rootTitle = this.currentPPT.fileName.replace('.pptx', '').replace('.ppt', '');
        
        mindmap += `${rootTitle}\n`;
        
        this.extractedData.slides.forEach(slide => {
            if (slide.corePoints.length > 0 || slide.titles.length > 0) {
                const title = slide.title || `第 ${slide.index} 页`;
                mindmap += `├─ ${title}\n`;
                slide.corePoints.forEach((point, idx) => {
                    const prefix = idx === slide.corePoints.length - 1 ? '└─ ' : '├─ ';
                    mindmap += `│  ${prefix}${point.length > 40 ? point.substring(0, 40) + '...' : point}\n`;
                });
            }
        });

        this.mindmapContent.textContent = mindmap;
        this.mindmapSection.style.display = 'block';
        this.mindmapSection.scrollIntoView({ behavior: 'smooth' });
        
        return mindmap;
    }

    renderResults() {
        // 渲染汇总
        this.summaryContent.textContent = this.extractedData.summary;

        // 清空分页
        this.pagesTabs.innerHTML = '';
        this.pagesContent.innerHTML = '';

        // 渲染分页
        this.extractedData.slides.forEach((slide, idx) => {
            // 创建标签
            const tab = document.createElement('div');
            tab.className = `page-tab ${idx === 0 ? 'active' : ''}`;
            tab.textContent = `第${slide.index}页`;
            tab.onclick = () => this.switchPage(slide.index);
            this.pagesTabs.appendChild(tab);

            // 创建内容
            const content = document.createElement('div');
            content.className = `page-content page-content-${slide.index} ${idx === 0 ? 'active' : ''}`;
            
            let html = `<div class="page-item">`;
            html += `<h4>📄 第 ${slide.index} 页 · ${slide.title}</h4>`;

            if (slide.titles.length > 1) {
                html += `<div class="knowledge-block">
                    <h5>📌 标题层级</h5>
                    <ul>
                    ${slide.titles.slice(1).map(t => `<li>${t}</li>`).join('')}
                    </ul>
                </div>`;
            }

            if (slide.corePoints.length > 0) {
                html += `<div class="knowledge-block">
                    <h5>💡 核心知识点</h5>
                    <ul>
                    ${slide.corePoints.map(p => `<li>${p}</li>`).join('')}
                    </ul>
                </div>`;
            }

            if (slide.supplementary.length > 0) {
                html += `<div class="knowledge-block">
                    <h5>📝 补充说明</h5>
                    <div class="knowledge-text">
                    ${slide.supplementary.map(s => `<p>${s}</p>`).join('')}
                    </div>
                </div>`;
            }

            if (slide.keywords.length > 0) {
                html += `<div class="knowledge-block">
                    <h5>🔑 关键词</h5>
                    <div class="knowledge-text">${slide.keywords.join('、')}</div>
                </div>`;
            }

            if (!slide.text.trim()) {
                html += `<p style="color: #999;">此页面没有检测到文本内容（可能是全图片页面）</p>`;
            }

            html += `</div>`;
            content.innerHTML = html;
            this.pagesContent.appendChild(content);
        });
    }

    switchPage(pageIndex) {
        // 切换标签
        document.querySelectorAll('.page-tab').forEach(tab => {
            tab.classList.remove('active');
        });
        document.querySelectorAll(`.page-tab`)[pageIndex - 1].classList.add('active');

        // 切换内容
        document.querySelectorAll('.page-content').forEach(content => {
            content.classList.remove('active');
        });
        document.querySelector(`.page-content-${pageIndex}`).classList.add('active');
        document.querySelector(`.page-content-${pageIndex}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    updateProgress(percent, text) {
        this.progressFill.style.width = percent + '%';
        this.progressText.textContent = text;
    }

    getAllText() {
        let text = this.extractedData.summary + '\n\n---\n\n';
        this.extractedData.slides.forEach(slide => {
            text += `【第 ${slide.index} 页】${slide.title}\n`;
            slide.corePoints.forEach(point => {
                text += `• ${point}\n`;
            });
            text += '\n';
        });
        return text;
    }
}

// 全局函数
let extractor = null;

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function copyAllText() {
    const text = extractor.getAllText();
    navigator.clipboard.writeText(text).then(() => {
        showToast('已复制全部内容到剪贴板');
    }).catch(() => {
        showToast('复制失败，请手动复制');
    });
}

function exportAllToTxt() {
    const text = extractor.getAllText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = extractor.currentPPT.fileName.replace('.pptx', '').replace('.ppt', '') + '-知识点提取.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('文件已下载');
}

function generateMindMap() {
    const mindmap = extractor.generateMindMap();
    showToast('思维导图已生成');
}

function resetPage() {
    location.reload();
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    extractor = new PPTExtractor();
    console.log('PPT知识点提取器已就绪');
});
