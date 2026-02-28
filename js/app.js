// --- Engine Lingüístico (JS) ---
const dictionary = new Set([
    'hola', 'mexico', 'alumno', 'tarea', 'escuela', 'clase', 'educacion', 'telesecundaria', 'primero', 'grado', 'lenguaje', 'comunicacion',
    'el', 'la', 'los', 'las', 'un', 'una', 'casa', 'niño', 'niña', 'estudiante', 'profesor', 'maestro', 'libro', 'cuaderno', 'lapiz',
    'pizarrón', 'mesa', 'silla', 'patio', 'recreo', 'amigo', 'juego', 'leer', 'escribir', 'contar', 'sumar', 'restar', 'numeros', 'letras',
    'familia', 'mama', 'papa', 'hermano', 'hermana', 'abuelo', 'abuela', 'perro', 'gato', 'animal', 'planta', 'flor', 'sol', 'luna', 'estrellas'
]);

class LinguisticAnalyzer {
    analyze(text) {
        const words = text.split(/\s+/);
        const errors = [];
        let lastWord = "";

        words.forEach((word, index) => {
            const clean = word.toLowerCase().replace(/[^\wáéíóúÁÉÍÓÚñÑ]/g, '');

            // 1. Ortografía & Misspelling
            if (clean.length > 3 && !dictionary.has(clean)) {
                errors.push({
                    word: word,
                    type: 'spelling',
                    suggestion: `Verifica "${word}"`,
                    explanation: 'Palabra no reconocida.'
                });
            }

            // 2. Repetición innecesaria (Redacción confusa - Amarillo)
            if (clean === lastWord && clean.length > 2) {
                errors.push({
                    word: word,
                    type: 'grammar', // Amarillo
                    suggestion: `Palabra repetida: "${word}"`,
                    explanation: 'Evita repetir la misma palabra consecutivamente.'
                });
            }
            lastWord = clean;
        });

        // 3. Puntuación - Punto Final
        if (text.length > 0 && !text.trim().endsWith('.')) {
            errors.push({
                word: text.trim().split(' ').pop(),
                type: 'punctuation',
                suggestion: 'Añadir punto final',
                explanation: 'Las oraciones deben terminar con punto.'
            });
        }

        // 4. Puntuación - Espacios después de coma
        const commaCheck = text.match(/,\S/g);
        if (commaCheck) {
            errors.push({
                word: ',',
                type: 'punctuation',
                suggestion: 'Espacio tras la coma',
                explanation: 'Falta un espacio después de una coma.'
            });
        }

        const score = Math.max(0, 10 - (errors.length * 0.4)).toFixed(1);
        return { originalText: text, errors, score };
    }
}

const analyzer = new LinguisticAnalyzer();

// --- UI Logic ---
let stream = null;

async function switchView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');

    if (viewId === 'scan-view') {
        startCamera();
    } else {
        stopCamera();
    }
}

async function startCamera() {
    const video = document.getElementById('webcam');
    try {
        stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
        });
        video.srcObject = stream;
    } catch (err) {
        alert("No se pudo acceder a la cámara: " + err);
    }
}

function stopCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
}

// --- OCR Process ---
document.getElementById('capture-btn').onclick = async () => {
    const video = document.getElementById('webcam');
    const canvas = document.getElementById('photo-canvas');
    const ctx = canvas.getContext('2d');

    // Capture frame
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);

    const imageData = canvas.toDataURL('image/jpeg');
    processImage(imageData);
};

document.getElementById('file-input').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.type === "application/pdf") {
        processPDF(file);
    } else {
        const reader = new FileReader();
        reader.onload = (event) => processImage(event.target.result);
        reader.readAsDataURL(file);
    }
};

async function processPDF(file) {
    const loader = document.getElementById('loader');
    document.getElementById('loader-text').innerText = "Renderizando PDF...";
    loader.classList.remove('hidden');

    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
        const page = await pdf.getPage(1); // Procesamos la primera página
        const viewport = page.getViewport({ scale: 2.0 }); // Alta calidad

        const canvas = document.getElementById('photo-canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport: viewport }).promise;
        const imageData = canvas.toDataURL('image/jpeg');

        document.getElementById('loader-text').innerText = "Procesando texto con IA...";
        processImage(imageData);
    } catch (err) {
        alert("Error al procesar el PDF: " + err);
        loader.classList.add('hidden');
    }
}

async function processImage(imageSource) {
    const loader = document.getElementById('loader');
    loader.classList.remove('hidden');

    try {
        const { data: { text } } = await Tesseract.recognize(imageSource, 'spa');
        const results = analyzer.analyze(text);
        showResults(results);
    } catch (err) {
        alert("Error en el escaneo: " + err);
    } finally {
        loader.classList.add('hidden');
    }
}

function showResults(data) {
    switchView('result-view');
    document.getElementById('score-value').innerText = data.score;

    // Highlight Text
    let highlightedHtml = data.originalText;
    // Sort errors by word length descending to prevent replacing parts of longer words
    const uniqueErrors = [...new Map(data.errors.map(item => [item.word, item])).values()];

    uniqueErrors.forEach(err => {
        let className = 'error-spelling'; // Default
        if (err.type === 'punctuation') className = 'error-punctuation';
        if (err.type === 'grammar') className = 'error-grammar'; // Amarillo

        // Use regex with word boundaries to avoid replacing parts of other words
        const escapedWord = err.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`\\b${escapedWord}\\b`, 'gi');
        highlightedHtml = highlightedHtml.replace(regex, match => `<span class="error-tag ${className}">${match}</span>`);
    });
    document.getElementById('highlighted-text').innerHTML = highlightedHtml;

    // Suggestions List
    list.innerHTML = data.errors.map(err => {
        let borderColor = '#ff5252'; // Rojo
        if (err.type === 'punctuation') borderColor = '#448aff'; // Azul
        if (err.type === 'grammar') borderColor = '#ffc107'; // Amarillo

        return `
        <div class="text-container" style="background: rgba(255,255,255,0.05); border-left: 4px solid ${borderColor}">
            <strong>${err.word}:</strong> ${err.suggestion}<br>
            <small><em>${err.explanation}</em></small>
        </div>
    `}).join('');

    // Global data for PDF
    window.currentResults = data;
}

async function generateReport() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const data = window.currentResults;

    doc.setFontSize(22);
    doc.text("Reporte de Escaneo Educativo", 20, 20);
    doc.setFontSize(14);
    doc.text(`Calificación: ${data.score} / 10`, 20, 40);
    doc.text("Texto Original:", 20, 60);
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(data.originalText, 170), 20, 70);

    doc.save("reporte-educativo.pdf");
}
