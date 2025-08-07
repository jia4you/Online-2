class VFXVideoGenerator {
    constructor() {
        this.initializeElements();
        this.initializeVariables();
        this.setupEventListeners();
        this.setCanvasSize();
        
        // Handle window resize
        window.addEventListener('resize', () => this.setCanvasSize());
    }

    initializeElements() {
        // DOM Elements
        this.videoCanvas = document.getElementById('videoCanvas');
        this.ctx = this.videoCanvas.getContext('2d');
        this.uploadBtn = document.getElementById('uploadBtn');
        this.startCameraBtn = document.getElementById('startCameraBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.effectOptions = document.querySelectorAll('.effect-option');
        this.intensitySlider = document.getElementById('intensitySlider');
        this.intensityValue = document.getElementById('intensityValue');
        this.speedSlider = document.getElementById('speedSlider');
        this.speedValue = document.getElementById('speedValue');
        this.colorPicker = document.getElementById('colorPicker');
        this.saveImageBtn = document.getElementById('saveImageBtn');
        this.recordBtn = document.getElementById('recordBtn');
        this.stopRecordBtn = document.getElementById('stopRecordBtn');
        this.loading = document.querySelector('.loading');
        this.notification = document.getElementById('notification');
        this.cameraPermission = document.getElementById('cameraPermission');
        this.allowCameraBtn = document.getElementById('allowCameraBtn');
        this.cancelCameraBtn = document.getElementById('cancelCameraBtn');
        this.fileInput = document.getElementById('fileInput');
    }

    initializeVariables() {
        // Video variables
        this.video = document.createElement('video');
        this.video.crossOrigin = 'anonymous';
        this.stream = null;
        this.currentEffect = 'none';
        this.effectIntensity = 0.5;
        this.effectSpeed = 0.5;
        this.effectColor = [255, 0, 0];
        this.animationId = null;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.particles = [];
        this.lastFrameTime = 0;
        this.permissionRequested = false;
        this.isProcessing = false;
    }

    setupEventListeners() {
        // Effect selection
        this.effectOptions.forEach(option => {
            option.addEventListener('click', (e) => this.selectEffect(e.target));
        });

        // Slider controls
        this.intensitySlider.addEventListener('input', (e) => {
            this.effectIntensity = e.target.value / 100;
            this.intensityValue.textContent = e.target.value;
        });

        this.speedSlider.addEventListener('input', (e) => {
            this.effectSpeed = e.target.value / 100;
            this.speedValue.textContent = e.target.value;
        });

        this.colorPicker.addEventListener('input', (e) => {
            const hex = e.target.value;
            this.effectColor = [
                parseInt(hex.substr(1, 2), 16),
                parseInt(hex.substr(3, 2), 16),
                parseInt(hex.substr(5, 2), 16)
            ];
        });

        // Video controls
        this.uploadBtn.addEventListener('click', () => this.uploadVideo());
        this.startCameraBtn.addEventListener('click', () => this.handleCameraStart());
        this.stopBtn.addEventListener('click', () => this.stopVideo());

        // Export controls
        this.saveImageBtn.addEventListener('click', () => this.saveImage());
        this.recordBtn.addEventListener('click', () => this.startRecording());
        this.stopRecordBtn.addEventListener('click', () => this.stopRecording());

        // Permission dialog
        this.allowCameraBtn.addEventListener('click', () => this.handleCameraPermission());
        this.cancelCameraBtn.addEventListener('click', () => this.hideCameraPermissionDialog());

        // File input
        this.fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
    }

    setCanvasSize() {
        const container = this.videoCanvas.parentElement;
        this.videoCanvas.width = container.offsetWidth;
        this.videoCanvas.height = container.offsetHeight;
    }

    showNotification(message, type = 'info', duration = 3000) {
        this.notification.textContent = message;
        this.notification.className = 'notification show';
        
        if (type !== 'info') {
            this.notification.classList.add(type);
        }
        
        setTimeout(() => {
            this.notification.classList.remove('show');
            setTimeout(() => {
                this.notification.className = 'notification';
            }, 400);
        }, duration);
    }

    selectEffect(element) {
        this.effectOptions.forEach(opt => opt.classList.remove('active'));
        element.classList.add('active');
        this.currentEffect = element.dataset.effect;
        this.resetParticles();
    }

    uploadVideo() {
        this.fileInput.click();
    }

    handleFileUpload(event) {
        const file = event.target.files[0];
        if (file) {
            if (!file.type.startsWith('video/')) {
                this.showNotification('Please select a valid video file', 'error');
                return;
            }
            
            this.stopVideo();
            this.video.src = URL.createObjectURL(file);
            this.video.loop = true;
            this.startVideo();
        }
    }

    async handleCameraStart() {
        if (!this.permissionRequested) {
            await this.initCamera();
        } else {
            this.showCameraPermissionDialog();
        }
    }

    showCameraPermissionDialog() {
        this.cameraPermission.style.display = 'flex';
    }

    hideCameraPermissionDialog() {
        this.cameraPermission.style.display = 'none';
    }

    async handleCameraPermission() {
        this.hideCameraPermissionDialog();
        await this.initCamera();
    }

    async checkCameraPermission() {
        try {
            const permissionStatus = await navigator.permissions.query({ name: 'camera' });
            return permissionStatus.state;
        } catch (e) {
            return 'prompt';
        }
    }

    async initCamera() {
        this.stopVideo();
        this.loading.style.display = 'flex';
        this.permissionRequested = true;
        
        try {
            const permissionState = await this.checkCameraPermission();
            
            if (permissionState === 'denied') {
                this.loading.style.display = 'none';
                this.showCameraPermissionDialog();
                this.showNotification('Camera access was previously denied. Please allow camera access in your browser settings.', 'error');
                return;
            }
            
            let constraints = {
                video: {
                    width: { ideal: 1280, max: 1920 },
                    height: { ideal: 720, max: 1080 },
                    facingMode: 'user',
                    frameRate: { ideal: 30, max: 60 }
                }
            };
            
            try {
                this.stream = await navigator.mediaDevices.getUserMedia(constraints);
            } catch (err) {
                console.log('Trying with basic constraints due to:', err.message);
                constraints = { video: true };
                this.stream = await navigator.mediaDevices.getUserMedia(constraints);
            }
            
            this.video.srcObject = this.stream;
            this.startVideo();
            this.loading.style.display = 'none';
            this.showNotification('Camera started successfully!', 'success');
            
        } catch (err) {
            console.error('Camera error:', err);
            this.loading.style.display = 'none';
            
            let errorMessage = 'Could not access camera: ';
            switch (err.name) {
                case 'NotAllowedError':
                    errorMessage += 'Permission denied. Please allow camera access.';
                    this.showCameraPermissionDialog();
                    break;
                case 'NotFoundError':
                    errorMessage += 'No camera found on this device.';
                    break;
                case 'NotReadableError':
                    errorMessage += 'Camera is already in use by another application.';
                    break;
                case 'OverconstrainedError':
                    errorMessage += 'Camera constraints could not be satisfied.';
                    break;
                default:
                    errorMessage += err.message;
            }
            
            this.showNotification(errorMessage, 'error', 5000);
        }
    }

    startVideo() {
        this.video.play().then(() => {
            this.stopBtn.disabled = false;
            this.isProcessing = true;
            this.processVideo();
        }).catch(err => {
            this.showNotification('Error playing video: ' + err.message, 'error');
        });
    }

    stopVideo() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        
        this.isProcessing = false;
        this.video.pause();
        
        if (this.video.src && this.video.src.startsWith('blob:')) {
            URL.revokeObjectURL(this.video.src);
        }
        
        this.video.src = '';
        this.video.srcObject = null;
        
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }
        
        this.stopBtn.disabled = true;
        this.stopRecording();
        this.ctx.clearRect(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        this.resetParticles();
    }

    processVideo(timestamp) {
        if (!this.isProcessing || this.video.paused || this.video.ended) return;
        
        const deltaTime = timestamp - this.lastFrameTime || 16;
        this.lastFrameTime = timestamp;
        
        try {
            // Draw video frame
            this.ctx.drawImage(this.video, 0, 0, this.videoCanvas.width, this.videoCanvas.height);
            
            // Apply selected effect
            this.applyEffect(deltaTime);
            
        } catch (err) {
            console.error('Error processing video frame:', err);
        }
        
        this.animationId = requestAnimationFrame((ts) => this.processVideo(ts));
    }

    applyEffect(deltaTime) {
        switch (this.currentEffect) {
            case 'glitch':
                this.applyGlitchEffect();
                break;
            case 'pixelate':
                this.applyPixelateEffect();
                break;
            case 'invert':
                this.applyInvertEffect();
                break;
            case 'grayscale':
                this.applyGrayscaleEffect();
                break;
            case 'sepia':
                this.applySepiaEffect();
                break;
            case 'edge':
                this.applyEdgeDetection();
                break;
            case 'blur':
                this.applyBlurEffect();
                break;
            case 'sharpen':
                this.applySharpenEffect();
                break;
            case 'rain':
                this.updateRainEffect(deltaTime);
                break;
            case 'snow':
                this.updateSnowEffect(deltaTime);
                break;
            case 'fire':
                this.updateFireEffect(deltaTime);
                break;
            case 'matrix':
                this.updateMatrixEffect(deltaTime);
                break;
            case 'neon':
                this.applyNeonEffect();
                break;
        }
    }

    applyGlitchEffect() {
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        const intensity = Math.floor(this.effectIntensity * 20);
        
        // Digital noise
        for (let i = 0; i < data.length; i += 4) {
            if (Math.random() < this.effectIntensity / 10) {
                const offset = Math.floor(Math.random() * intensity * 2) - intensity;
                const j = i + offset * 4;
                
                if (j >= 0 && j < data.length) {
                    data[i] = data[j];
                    data[i + 1] = data[j + 1];
                    data[i + 2] = data[j + 2];
                }
            }
        }
        
        this.ctx.putImageData(imageData, 0, 0);
        
        // Horizontal displacement
        if (this.effectIntensity > 0.2) {
            const lines = Math.floor(this.effectIntensity * 10);
            for (let i = 0; i < lines; i++) {
                const y = Math.floor(Math.random() * this.videoCanvas.height);
                const height = Math.floor(Math.random() * 5) + 1;
                const displacement = (Math.random() - 0.5) * this.effectIntensity * 100;
                
                const imageData = this.ctx.getImageData(0, y, this.videoCanvas.width, height);
                this.ctx.putImageData(imageData, displacement, y);
            }
        }
        
        // Scan lines
        if (this.effectIntensity > 0.3) {
            this.ctx.strokeStyle = `rgba(0, 255, 0, ${this.effectIntensity / 5})`;
            this.ctx.lineWidth = 1;
            
            for (let y = 0; y < this.videoCanvas.height; y += 4) {
                if (Math.random() < this.effectIntensity / 3) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(0, y);
                    this.ctx.lineTo(this.videoCanvas.width, y);
                    this.ctx.stroke();
                }
            }
        }
    }

    applyPixelateEffect() {
        const size = Math.max(1, Math.floor((1 - this.effectIntensity) * 30) + 1);
        const w = this.videoCanvas.width;
        const h = this.videoCanvas.height;
        
        // Create temporary canvas for pixelation
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');
        tempCanvas.width = Math.floor(w / size);
        tempCanvas.height = Math.floor(h / size);
        
        tempCtx.drawImage(this.videoCanvas, 0, 0, tempCanvas.width, tempCanvas.height);
        
        this.ctx.imageSmoothingEnabled = false;
        this.ctx.drawImage(tempCanvas, 0, 0, w, h);
        this.ctx.imageSmoothingEnabled = true;
    }

    applyInvertEffect() {
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const intensity = this.effectIntensity;
            data[i] = data[i] * (1 - intensity) + (255 - data[i]) * intensity;
            data[i + 1] = data[i + 1] * (1 - intensity) + (255 - data[i + 1]) * intensity;
            data[i + 2] = data[i + 2] * (1 - intensity) + (255 - data[i + 2]) * intensity;
        }
        
        this.ctx.putImageData(imageData, 0, 0);
    }

    applyGrayscaleEffect() {
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const avg = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
            const intensity = this.effectIntensity;
            
            data[i] = data[i] * (1 - intensity) + avg * intensity;
            data[i + 1] = data[i + 1] * (1 - intensity) + avg * intensity;
            data[i + 2] = data[i + 2] * (1 - intensity) + avg * intensity;
        }
        
        this.ctx.putImageData(imageData, 0, 0);
    }

    applySepiaEffect() {
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            
            const sepiaR = Math.min(255, (r * 0.393) + (g * 0.769) + (b * 0.189));
            const sepiaG = Math.min(255, (r * 0.349) + (g * 0.686) + (b * 0.168));
            const sepiaB = Math.min(255, (r * 0.272) + (g * 0.534) + (b * 0.131));
            
            const intensity = this.effectIntensity;
            data[i] = r * (1 - intensity) + sepiaR * intensity;
            data[i + 1] = g * (1 - intensity) + sepiaG * intensity;
            data[i + 2] = b * (1 - intensity) + sepiaB * intensity;
        }
        
        this.ctx.putImageData(imageData, 0, 0);
    }

    applyEdgeDetection() {
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        const tempData = new Uint8ClampedArray(data);
        const width = this.videoCanvas.width;
        const height = this.videoCanvas.height;
        const threshold = this.effectIntensity * 100;
        
        const kernelX = [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]];
        const kernelY = [[-1, -2, -1], [0, 0, 0], [1, 2, 1]];
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let pixelX = 0;
                let pixelY = 0;
                
                for (let ky = -1; ky <= 1; ky++) {
                    for (let kx = -1; kx <= 1; kx++) {
                        const pos = ((y + ky) * width + (x + kx)) * 4;
                        const gray = tempData[pos] * 0.3 + tempData[pos + 1] * 0.59 + tempData[pos + 2] * 0.11;
                        
                        pixelX += gray * kernelX[ky + 1][kx + 1];
                        pixelY += gray * kernelY[ky + 1][kx + 1];
                    }
                }
                
                const magnitude = Math.sqrt(pixelX * pixelX + pixelY * pixelY);
                const pos = (y * width + x) * 4;
                
                if (magnitude > threshold) {
                    data[pos] = data[pos + 1] = data[pos + 2] = 255;
                } else {
                    data[pos] = data[pos + 1] = data[pos + 2] = 0;
                }
            }
        }
        
        this.ctx.putImageData(imageData, 0, 0);
    }

    applyBlurEffect() {
        const radius = Math.floor(this.effectIntensity * 15);
        if (radius < 1) return;
        
        this.ctx.filter = `blur(${radius}px)`;
        this.ctx.drawImage(this.videoCanvas, 0, 0);
        this.ctx.filter = 'none';
    }

    applySharpenEffect() {
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        const tempData = new Uint8ClampedArray(data);
        const width = this.videoCanvas.width;
        const height = this.videoCanvas.height;
        const amount = this.effectIntensity * 3;
        
        const kernel = [[0, -1, 0], [-1, 5, -1], [0, -1, 0]];
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                for (let c = 0; c < 3; c++) {
                    let value = 0;
                    
                    for (let ky = -1; ky <= 1; ky++) {
                        for (let kx = -1; kx <= 1; kx++) {
                            const pos = ((y + ky) * width + (x + kx)) * 4 + c;
                            value += tempData[pos] * kernel[ky + 1][kx + 1];
                        }
                    }
                    
                    const pos = (y * width + x) * 4 + c;
                    data[pos] = Math.max(0, Math.min(255, tempData[pos] + (value - tempData[pos]) * amount));
                }
            }
        }
        
        this.ctx.putImageData(imageData, 0, 0);
    }

    applyNeonEffect() {
        // Apply edge detection first
        const imageData = this.ctx.getImageData(0, 0, this.videoCanvas.width, this.videoCanvas.height);
        const data = imageData.data;
        const tempData = new Uint8ClampedArray(data);
        const width = this.videoCanvas.width;
        const height = this.videoCanvas.height;
        
        // Edge detection
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let pixelX = 0;
                let pixelY = 0;
                
                for (let ky = -1; ky <= 1; ky++) {
                    for (let kx = -1; kx <= 1; kx++) {
                        const pos = ((y + ky) * width + (x + kx)) * 4;
                        const gray = tempData[pos] * 0.3 + tempData[pos + 1] * 0.59 + tempData[pos + 2] * 0.11;
                        
                        pixelX += gray * (kx === 0 ? 0 : kx);
                        pixelY += gray * (ky === 0 ? 0 : ky);
                    }
                }
                
                const magnitude = Math.sqrt(pixelX * pixelX + pixelY * pixelY);
                const pos = (y * width + x) * 4;
                
                if (magnitude > 50 * this.effectIntensity) {
                    data[pos] = this.effectColor[0];
                    data[pos + 1] = this.effectColor[1];
                    data[pos + 2] = this.effectColor[2];
                } else {
                    data[pos] = data[pos + 1] = data[pos + 2] = 0;
                }
            }
        }
        
        this.ctx.putImageData(imageData, 0, 0);
        
        // Add glow effect
        this.ctx.shadowColor = `rgb(${this.effectColor[0]}, ${this.effectColor[1]}, ${this.effectColor[2]})`;
        this.ctx.shadowBlur = 20 * this.effectIntensity;
        this.ctx.globalCompositeOperation = 'screen';
        this.ctx.drawImage(this.videoCanvas, 0, 0);
        this.ctx.globalCompositeOperation = 'source-over';
        this.ctx.shadowBlur = 0;
    }

    resetParticles() {
        this.particles = [];
    }

    updateRainEffect(deltaTime) {
        const spawnRate = 0.3 * this.effectSpeed;
        
        if (Math.random() < spawnRate) {
            this.particles.push({
                x: Math.random() * this.videoCanvas.width,
                y: -10,
                speed: 5 + Math.random() * 15 * this.effectSpeed,
                length: 10 + Math.random() * 30 * this.effectIntensity,
                opacity: 0.3 + this.effectIntensity * 0.7
            });
        }
        
        this.ctx.strokeStyle = `rgba(${this.effectColor[0]}, ${this.effectColor[1]}, ${this.effectColor[2]}, 0.8)`;
        this.ctx.lineWidth = 2;
        
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            
            this.ctx.globalAlpha = p.opacity;
            this.ctx.beginPath();
            this.ctx.moveTo(p.x, p.y);
            this.ctx.lineTo(p.x - 2, p.y + p.length);
            this.ctx.stroke();
            
            p.y += p.speed * (deltaTime / 16);
            
            if (p.y > this.videoCanvas.height + p.length) {
                this.particles.splice(i, 1);
            }
        }
        
        this.ctx.globalAlpha = 1;
    }

    updateSnowEffect(deltaTime) {
        const spawnRate = 0.2 * this.effectSpeed;
        
        if (Math.random() < spawnRate) {
            this.particles.push({
                x: Math.random() * this.videoCanvas.width,
                y: -5,
                speed: 1 + Math.random() * 4 * this.effectSpeed,
                size: 2 + Math.random() * 4 * this.effectIntensity,
                sway: (Math.random() - 0.5) * 2,
                opacity: 0.5 + this.effectIntensity * 0.5
            });
        }
        
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            
            this.ctx.globalAlpha = p.opacity;
            this.ctx.fillStyle = 'white';
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
            
            p.y += p.speed * (deltaTime / 16);
            p.x += p.sway * this.effectIntensity * (deltaTime / 16);
            
            if (p.y > this.videoCanvas.height) {
                this.particles.splice(i, 1);
            }
        }
        
        this.ctx.globalAlpha = 1;
    }

    updateFireEffect(deltaTime) {
        const spawnRate = 0.5 * this.effectSpeed;
        
        if (Math.random() < spawnRate) {
            this.particles.push({
                x: Math.random() * this.videoCanvas.width,
                y: this.videoCanvas.height,
                speed: -3 - Math.random() * 8 * this.effectSpeed,
                size: 8 + Math.random() * 15 * this.effectIntensity,
                life: 1,
                decay: 0.005 + Math.random() * 0.015 * this.effectSpeed,
                sway: (Math.random() - 0.5) * 3
            });
        }
        
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            
            const alpha = p.life * 0.8;
            const red = Math.floor(this.effectColor[0] * p.life);
            const green = Math.floor(this.effectColor[1] * p.life * 0.5);
            const blue = Math.floor(this.effectColor[2] * p.life * 0.1);
            
            this.ctx.globalAlpha = alpha;
            this.ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            this.ctx.fill();
            
            p.y += p.speed * (deltaTime / 16);
            p.x += p.sway * (deltaTime / 16);
            p.life -= p.decay * (deltaTime / 16);
            
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
        
        this.ctx.globalAlpha = 1;
    }

    updateMatrixEffect(deltaTime) {
        // Create falling characters effect
        if (!this.matrixColumns) {
            this.matrixColumns = [];
            const columnCount = Math.floor(this.videoCanvas.width / 20);
            for (let i = 0; i < columnCount; i++) {
                this.matrixColumns.push({
                    x: i * 20,
                    y: Math.random() * this.videoCanvas.height,
                    speed: 2 + Math.random() * 8 * this.effectSpeed,
                    chars: []
                });
            }
        }
        
        // Matrix characters
        const chars = '01アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
        
        this.ctx.font = '16px monospace';
        
        for (let col of this.matrixColumns) {
            // Add new character at top
            if (Math.random() < 0.1 * this.effectSpeed) {
                col.chars.unshift({
                    char: chars[Math.floor(Math.random() * chars.length)],
                    y: 0,
                    opacity: 1
                });
            }
            
            // Update and draw characters
            for (let i = col.chars.length - 1; i >= 0; i--) {
                const char = col.chars[i];
                
                const opacity = char.opacity * this.effectIntensity;
                this.ctx.fillStyle = `rgba(${this.effectColor[0]}, ${this.effectColor[1]}, ${this.effectColor[2]}, ${opacity})`;
                this.ctx.fillText(char.char, col.x, char.y);
                
                char.y += col.speed * (deltaTime / 16);
                char.opacity *= 0.98;
                
                if (char.y > this.videoCanvas.height || char.opacity < 0.1) {
                    col.chars.splice(i, 1);
                }
            }
        }
    }

    saveImage() {
        if (!this.isProcessing) {
            this.showNotification('No active video to capture', 'warning');
            return;
        }
        
        try {
            const link = document.createElement('a');
            link.download = `vfx-snapshot-${new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-')}.png`;
            link.href = this.videoCanvas.toDataURL('image/png', 0.9);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            this.showNotification('Image saved successfully!', 'success');
        } catch (err) {
            this.showNotification('Error saving image: ' + err.message, 'error');
        }
    }

    startRecording() {
        if (!this.isProcessing) {
            this.showNotification('Start video first before recording', 'warning');
            return;
        }
        
        this.recordedChunks = [];
        const stream = this.videoCanvas.captureStream(30);
        
        try {
            // Try different codecs in order of preference
            const mimeTypes = [
                'video/webm;codecs=vp9,opus',
                'video/webm;codecs=vp8,opus',
                'video/webm;codecs=h264',
                'video/webm',
                'video/mp4'
            ];
            
            let selectedMimeType = null;
            for (const mimeType of mimeTypes) {
                if (MediaRecorder.isTypeSupported(mimeType)) {
                    selectedMimeType = mimeType;
                    break;
                }
            }
            
            if (!selectedMimeType) {
                throw new Error('No supported video format found');
            }
            
            this.mediaRecorder = new MediaRecorder(stream, { 
                mimeType: selectedMimeType,
                videoBitsPerSecond: 2500000
            });
            
        } catch (e) {
            this.mediaRecorder = new MediaRecorder(stream);
        }
        
        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                this.recordedChunks.push(e.data);
            }
        };
        
        this.mediaRecorder.onstop = () => this.exportRecordedVideo();
        
        this.mediaRecorder.onerror = (e) => {
            console.error('MediaRecorder error:', e);
            this.showNotification('Recording error: ' + (e.error?.message || 'Unknown error'), 'error');
            this.recordBtn.disabled = false;
            this.stopRecordBtn.disabled = true;
        };
        
        try {
            this.mediaRecorder.start(100);
            this.recordBtn.disabled = true;
            this.stopRecordBtn.disabled = false;
            this.showNotification('Recording started...', 'success');
        } catch (err) {
            this.showNotification('Failed to start recording: ' + err.message, 'error');
        }
    }

    stopRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
            this.recordBtn.disabled = false;
            this.stopRecordBtn.disabled = true;
            this.showNotification('Recording stopped', 'info');
        }
    }

    exportRecordedVideo() {
        if (this.recordedChunks.length === 0) {
            this.showNotification('No recorded data available', 'error');
            return;
        }
        
        try {
            const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = `vfx-recording-${new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-')}.webm`;
            document.body.appendChild(a);
            a.click();
            
            setTimeout(() => {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                this.showNotification('Video saved successfully!', 'success');
            }, 100);
            
        } catch (err) {
            this.showNotification('Error exporting video: ' + err.message, 'error');
        }
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    try {
        new VFXVideoGenerator();
    } catch (err) {
        console.error('Failed to initialize VFX Video Generator:', err);
        
        // Show error notification
        const notification = document.getElementById('notification');
        if (notification) {
            notification.textContent = 'Failed to initialize application. Please refresh the page.';
            notification.classList.add('show', 'error');
        }
    }
});