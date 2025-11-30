/*
  app.js

  Client-side vector database demo.

  Vector representation:
  - We build a vocabulary from the documents added by the user.
  - Each document is represented as a term-frequency (TF) vector over that vocabulary.
  - Vectors are L2-normalized so cosine similarity is simply the dot product.

  Indexing:
  - The index is a simple array of objects: {id, text, vector}
  - When vocabulary grows, we expand existing vectors with zeros for new terms.

  Similarity:
  - Implemented cosine similarity between normalized vectors.
  - Search is a linear scan computing similarities and returning top-k results.

  Visualization:
  - We project high-dimensional vectors to 2D using random projection (two random weight vectors).
  - Canvas displays documents as nodes; new nodes animate in.
  - Query vector is shown in a different color and nearest neighbors are highlighted with lines.

*/

// ----- Data & Index -----
const Index = (function () {
    const docs = []; // {id, text, vector}
    let vocab = {}; // token -> idx
    let vocabSize = 0;

    function tokenize(s) {
        return s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    }

    // Add a document and update vocabulary/vectors
    function addDocument(text) {
        const tokens = tokenize(text);
        // update vocab with any new tokens
        let addedNew = false;
        for (const t of tokens) {
            if (!(t in vocab)) {
                vocab[t] = vocabSize++;
                addedNew = true;
            }
        }

        // re-embed existing docs if vocab grew
        if (addedNew) {
            for (const d of docs) {
                d.vector = embedText(d.text); // expands vector with zeros as needed
            }
        }

        const vector = embedText(text);
        const id = docs.length;
        docs.push({ id, text, vector });
        return docs[docs.length - 1];
    }

    // Build term-frequency vector for text
    function embedText(text) {
        const tokens = tokenize(text);
        const vec = new Array(vocabSize).fill(0);
        for (const t of tokens) {
            const idx = vocab[t];
            if (idx !== undefined) vec[idx] += 1;
        }
        // L2-normalize
        const norm = Math.hypot(...vec) || 1;
        for (let i = 0; i < vec.length; i++) vec[i] = vec[i] / norm;
        return vec;
    }

    function getDocs() { return docs; }
    function getVocab() { return Object.keys(vocab); }
    function clear() { docs.length = 0; vocab = {}; vocabSize = 0; }

    // Cosine similarity (vectors assumed normalized) -> dot product
    function cosine(a, b) {
        // handle different lengths by treating missing dims as zero
        const n = Math.max(a.length, b.length);
        let s = 0; for (let i = 0; i < n; i++) { s += (a[i] || 0) * (b[i] || 0); } return s;
    }

    // search for top-k similar docs given a query text
    function search(text, k = 5) {
        if (k < 1) k = 1;
        const q = embedText(text);
        const scores = docs.map(d => ({ id: d.id, text: d.text, score: cosine(q, d.vector) }));
        scores.sort((a, b) => b.score - a.score);
        return { queryVector: q, results: scores.slice(0, k) };
    }

    return { addDocument, embedText, getDocs, getVocab, clear, search };
})();

// ----- Visualization -----
const Viz = (function () {
    const canvas = document.getElementById('viz');
    const ctx = canvas.getContext('2d');
    let nodes = []; // each node: {id, x,y, targetX,targetY,alpha}
    let width = canvas.width, height = canvas.height;

    // Random projection vectors (to 2D)
    let projA = [], projB = [];
    function ensureProjection(dim) {
        if (projA.length === dim && projB.length === dim) return;
        projA = new Array(dim).fill(0).map(() => Math.random() * 2 - 1);
        projB = new Array(dim).fill(0).map(() => Math.random() * 2 - 1);
    }

    function project(vec) {
        ensureProjection(vec.length);
        let xa = 0, yb = 0;
        for (let i = 0; i < vec.length; i++) { const v = vec[i] || 0; xa += v * projA[i]; yb += v * projB[i]; }
        return [xa, yb];
    }

    function normalizeCoords(arr) {
        if (arr.length === 0) return [];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of arr) { if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0]; if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
        const dx = maxX - minX || 1; const dy = maxY - minY || 1;
        return arr.map(p => [(p[0] - minX) / dx, (p[1] - minY) / dy]);
    }

    function rebuildNodes() {
        const docs = Index.getDocs();
        const projs = docs.map(d => project(d.vector));
        const norm = normalizeCoords(projs);
        nodes = docs.map((d, i) => ({ id: d.id, x: width / 2, y: height / 2, targetX: (norm[i] ? norm[i][0] : 0.5) * width, targetY: (norm[i] ? norm[i][1] : 0.5) * height, alpha: 0, doc: d }));
    }

    function addNodeForDoc(doc) {
        // compute projection and place node with small animation
        const p = project(doc.vector);
        const norm = normalizeCoords([p])[0] || [0.5, 0.5];
        const node = { id: doc.id, x: width / 2, y: height / 2, targetX: norm[0] * width, targetY: norm[1] * height, alpha: 0, doc };
        nodes.push(node);
        return node;
    }

    // find node by id
    function nodeById(id) { return nodes.find(n => n.id === id); }

    // animation loop
    let queryHighlight = null; // {x,y,vec,results: [{id,score}],time}
    let draggedNode = null; // node being dragged
    let isDragging = false;

    function draw() {
        ctx.clearRect(0, 0, width, height);

        // update positions (only for non-dragged nodes)
        for (const n of nodes) {
            if (n !== draggedNode) {
                // easing to target
                n.x += (n.targetX - n.x) * 0.12;
                n.y += (n.targetY - n.y) * 0.12;
            }
            n.alpha += (1 - n.alpha) * 0.18;
        }

        // draw lines from query to top results
        if (queryHighlight) {
            const qx = queryHighlight.x, qy = queryHighlight.y;
            for (const r of queryHighlight.results) {
                const n = nodeById(r.id);
                if (!n) continue;
                ctx.beginPath();
                ctx.moveTo(qx, qy);
                ctx.lineTo(n.x, n.y);
                ctx.strokeStyle = `rgba(0,160,255,${0.18 + Math.min(0.6, r.score)})`;
                ctx.lineWidth = 1.6;
                ctx.stroke();
            }
        }

        // draw nodes
        for (const n of nodes) {
            const isResult = queryHighlight && queryHighlight.results.some(r => r.id === n.id);
            const isDragged = n === draggedNode;
            ctx.beginPath();
            const r = isResult ? 9 + 6 * queryHighlight.results.find(r => r.id === n.id).score : (isDragged ? 8 : 6);
            ctx.fillStyle = isResult ? '#7CFFE6' : (isDragged ? '#ffd86b' : '#8b96a6');
            ctx.globalAlpha = n.alpha * (isResult || isDragged ? 1 : 0.9);
            ctx.shadowBlur = isResult ? 12 : (isDragged ? 16 : 4);
            ctx.shadowColor = isResult ? 'rgba(124,255,230,0.18)' : (isDragged ? 'rgba(255,216,107,0.4)' : 'rgba(0,0,0,0.3)');
            ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.shadowBlur = 0;
        }

        requestAnimationFrame(draw);
    }

    function resize() {
        const rect = canvas.getBoundingClientRect();
        width = canvas.width = rect.width; height = canvas.height = rect.height;
        rebuildNodes();
    }

    // show query circle and compute its canvas coords
    function showQuery(queryVector, results) {
        // project query and normalize with docs
        ensureProjection(queryVector.length);
        const pq = project(queryVector);
        // to get normalized coords relative to nodes, project all docs too
        const docs = Index.getDocs();
        const all = docs.map(d => project(d.vector));
        all.push(pq);
        const normAll = normalizeCoords(all);
        const qnorm = normAll[normAll.length - 1];
        queryHighlight = { x: qnorm[0] * width, y: qnorm[1] * height, vec: queryVector, results };
    }

    // clear query highlight
    function clearQuery() { queryHighlight = null; }

    // hover/click handling: find closest node
    function findClosest(x, y) {
        let best = null, bd = Infinity; for (const n of nodes) { const d2 = (n.x - x) ** 2 + (n.y - y) ** 2; if (d2 < bd) { bd = d2; best = n; } } return best;
    }

    // Dragging functionality
    function startDrag(node) {
        draggedNode = node;
        isDragging = true;
        canvas.style.cursor = 'grabbing';
    }

    function updateDrag(x, y) {
        if (draggedNode) {
            draggedNode.x = x;
            draggedNode.y = y;
            draggedNode.targetX = x;
            draggedNode.targetY = y;
        }
    }

    function stopDrag() {
        draggedNode = null;
        isDragging = false;
        canvas.style.cursor = 'crosshair';
    }

    // init
    function init() {
        resize(); window.addEventListener('resize', resize);
        requestAnimationFrame(draw);
    }

    return { init, rebuildNodes, addNodeForDoc, showQuery, clearQuery, nodeById, findClosest, nodes, startDrag, updateDrag, stopDrag, isDragging: () => isDragging };
})();

// ----- File Processing -----
const FileProcessor = (function () {
    // Extract text from PDF using PDF.js
    async function readPDF(file) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let text = '';
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const pageText = content.items.map(item => item.str).join(' ');
            text += pageText + '\n';
        }
        return text.trim();
    }

    // Read text file
    async function readTextFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = e => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsText(file);
        });
    }

    // Process file based on type
    async function processFile(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext === 'pdf') {
            return await readPDF(file);
        } else if (['txt', 'md'].includes(ext)) {
            return await readTextFile(file);
        }
        throw new Error(`Unsupported file type: ${ext}`);
    }

    return { processFile };
})();

// ----- UI & interactions -----
document.addEventListener('DOMContentLoaded', () => {
    const addBtn = document.getElementById('add-doc');
    const docInput = document.getElementById('doc-input');
    const countEl = document.getElementById('doc-count');
    const vocabCountEl = document.getElementById('vocab-count');
    const loadDemo = document.getElementById('load-demo');
    const clearBtn = document.getElementById('clear');
    const searchBtn = document.getElementById('search');
    const queryInput = document.getElementById('query-input');
    const resultsDiv = document.getElementById('results');
    const topKInput = document.getElementById('top-k');
    const details = document.getElementById('node-details');
    const fileInput = document.getElementById('file-input');
    const uploadZone = document.getElementById('upload-zone');
    const processingOverlay = document.getElementById('processing-overlay');

    Viz.init();

    function refreshCount() {
        countEl.textContent = Index.getDocs().length;
        vocabCountEl.textContent = Index.getVocab().length;
    }

    function showProcessing() { processingOverlay.style.display = 'flex'; }
    function hideProcessing() { processingOverlay.style.display = 'none'; }

    addBtn.addEventListener('click', () => {
        const text = docInput.value.trim(); if (!text) return;
        showProcessing();
        setTimeout(() => {
            const doc = Index.addDocument(text);
            Viz.rebuildNodes();
            refreshCount();
            docInput.value = '';
            hideProcessing();
        }, 100);
    });

    // File upload handling
    fileInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;
        showProcessing();
        try {
            for (const file of files) {
                const text = await FileProcessor.processFile(file);
                if (text && text.trim()) {
                    Index.addDocument(text);
                }
            }
            Viz.rebuildNodes();
            refreshCount();
            fileInput.value = ''; // Reset input
        } catch (error) {
            console.error('Error processing files:', error);
            alert('Error processing files: ' + error.message);
        } finally {
            hideProcessing();
        }
    });

    // Drag and drop for upload zone
    uploadZone.addEventListener('click', () => fileInput.click());

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('drag-over');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('drag-over');
    });

    uploadZone.addEventListener('drop', async (e) => {
        e.preventDefault();
        uploadZone.classList.remove('drag-over');
        const files = Array.from(e.dataTransfer.files).filter(f => {
            const ext = f.name.split('.').pop().toLowerCase();
            return ['pdf', 'txt', 'md'].includes(ext);
        });
        if (files.length === 0) return;
        showProcessing();
        try {
            for (const file of files) {
                const text = await FileProcessor.processFile(file);
                if (text && text.trim()) {
                    Index.addDocument(text);
                }
            }
            Viz.rebuildNodes();
            refreshCount();
        } catch (error) {
            console.error('Error processing files:', error);
            alert('Error processing files: ' + error.message);
        } finally {
            hideProcessing();
        }
    });

    // Demo dataset with educational content
    const DEMO_DATASET = [
        'Artificial intelligence enables computers to learn from data and improve their performance over time through experience.',
        'Vector databases store embeddings for fast similarity search and semantic retrieval operations in high-dimensional spaces.',
        'Natural language processing converts text into numerical representations that capture semantic meaning using various embedding techniques.',
        'K-nearest neighbors is a simple similarity based retrieval method used in machine learning for classification and regression tasks.',
        'Visualization helps users understand high-dimensional spaces by projecting them into 2D or 3D coordinate systems.',
        'Deep learning models can generate rich embeddings that encode complex patterns in data using neural network architectures.',
        'Cosine similarity measures the angle between vectors and is widely used for text comparison and document similarity.',
        'Indexing structures like KD-trees and LSH enable efficient nearest neighbor search at scale for large datasets.',
        'Semantic search understands the intent and contextual meaning behind search queries rather than just matching keywords.',
        'Word embeddings like Word2Vec and GloVe capture semantic relationships between words in a continuous vector space.',
        'Transformer models revolutionized natural language processing by using attention mechanisms to process sequential data.',
        'Information retrieval systems rank documents based on relevance to user queries using various scoring algorithms.',
        'Machine learning algorithms can automatically discover patterns in data without being explicitly programmed for specific tasks.',
        'Neural networks consist of interconnected layers of nodes that process information through weighted connections.',
        'Dimensionality reduction techniques like PCA and t-SNE help visualize high-dimensional data in lower dimensions.'
    ];

    loadDemo.addEventListener('click', () => {
        showProcessing();
        setTimeout(() => {
            for (const d of DEMO_DATASET) Index.addDocument(d);
            Viz.rebuildNodes();
            refreshCount();
            hideProcessing();
        }, 100);
    });

    // Preview demo dataset
    const previewBtn = document.getElementById('preview-demo');
    const demoModal = document.getElementById('demo-modal');
    const closeModal = document.getElementById('close-modal');
    const demoPreview = document.getElementById('demo-preview');

    previewBtn.addEventListener('click', () => {
        demoPreview.innerHTML = DEMO_DATASET.map((text, idx) => `
            <div class="demo-item fade-in" style="animation-delay: ${idx * 0.03}s">
                <div class="demo-item-header">
                    <span class="demo-item-number">Document ${idx + 1}</span>
                </div>
                <div class="demo-item-text">${escapeHtml(text)}</div>
            </div>
        `).join('');
        demoModal.style.display = 'flex';
    });

    closeModal.addEventListener('click', () => {
        demoModal.style.display = 'none';
    });

    demoModal.addEventListener('click', (e) => {
        if (e.target === demoModal) demoModal.style.display = 'none';
    });

    clearBtn.addEventListener('click', () => {
        if (!confirm('Clear all documents from the index?')) return;
        Index.clear();
        Viz.rebuildNodes();
        Viz.clearQuery();
        refreshCount();
        resultsDiv.innerHTML = '';
        details.innerHTML = '<div class="empty-state"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><p>Hover over a node to see details</p></div>';
    });

    searchBtn.addEventListener('click', () => {
        const q = queryInput.value.trim();
        if (!q) {
            alert('Please enter a search query');
            return;
        }
        if (Index.getDocs().length === 0) {
            alert('No documents in index. Add some documents first!');
            return;
        }
        const k = parseInt(topKInput.value || '5', 10);
        const { queryVector, results } = Index.search(q, k);

        // update results panel with animation
        resultsDiv.innerHTML = '';
        if (results.length === 0) {
            resultsDiv.innerHTML = '<div class="empty-state"><p>No results found</p></div>';
            return;
        }

        results.forEach((r, idx) => {
            const el = document.createElement('div');
            el.className = 'result-item fade-in';
            el.style.animationDelay = `${idx * 0.05}s`;
            const preview = r.text.length > 120 ? r.text.substring(0, 120) + '...' : r.text;
            el.innerHTML = `<div>${escapeHtml(preview)}</div><div class="result-score">${r.score.toFixed(3)}</div>`;

            el.addEventListener('mouseenter', () => {
                Viz.showQuery(queryVector, results);
                const n = Viz.nodeById(r.id);
                if (n) {
                    details.innerHTML = `
                        <div class="fade-in">
                            <strong style="color: var(--accent); font-size: 1.1rem;">Document ${r.id}</strong>
                            <div style="margin-top: 12px; padding: 12px; background: rgba(0,0,0,0.3); border-radius: 8px; border-left: 3px solid var(--accent);">
                                ${escapeHtml(r.text)}
                            </div>
                            <div style="margin-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                                <div style="padding: 8px; background: rgba(0,0,0,0.2); border-radius: 6px; text-align: center;">
                                    <div style="color: var(--accent); font-weight: 600; font-size: 1.2rem;">${n.doc.vector.length}</div>
                                    <div style="color: var(--muted); font-size: 0.8rem;">Dimensions</div>
                                </div>
                                <div style="padding: 8px; background: rgba(0,0,0,0.2); border-radius: 6px; text-align: center;">
                                    <div style="color: var(--accent); font-weight: 600; font-size: 1.2rem;">${r.score.toFixed(3)}</div>
                                    <div style="color: var(--muted); font-size: 0.8rem;">Similarity</div>
                                </div>
                            </div>
                        </div>
                    `;
                }
            });
            el.addEventListener('mouseleave', () => { Viz.showQuery(queryVector, results); });
            el.addEventListener('click', () => {
                const n = Viz.nodeById(r.id);
                if (n) {
                    details.innerHTML = `
                        <div class="fade-in">
                            <strong style="color: var(--accent); font-size: 1.1rem;">Document ${r.id}</strong>
                            <div style="margin-top: 12px; padding: 12px; background: rgba(0,0,0,0.3); border-radius: 8px;">
                                ${escapeHtml(r.text)}
                            </div>
                        </div>
                    `;
                }
            });
            resultsDiv.appendChild(el);
        });

        // show query in viz
        Viz.showQuery(queryVector, results);
    });

    // Allow Enter key to trigger search
    queryInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') searchBtn.click();
    });

    // canvas hover and click for node tooltips
    const canvas = document.getElementById('viz');
    let tooltip = null;

    function createTooltip() { tooltip = document.createElement('div'); tooltip.className = 'tooltip'; document.body.appendChild(tooltip); }

    function showTooltip(html, x, y) { if (!tooltip) createTooltip(); tooltip.innerHTML = html; tooltip.style.left = (x + 12) + 'px'; tooltip.style.top = (y + 12) + 'px'; tooltip.style.display = 'block'; }
    function hideTooltip() { if (tooltip) tooltip.style.display = 'none'; }

    // Canvas interaction for dragging nodes
    let mouseDownNode = null;

    canvas.addEventListener('mousedown', (ev) => {
        const rect = canvas.getBoundingClientRect();
        const x = ev.clientX - rect.left, y = ev.clientY - rect.top;
        const n = Viz.findClosest(x, y);
        if (n && Math.hypot(n.x - x, n.y - y) < 24) {
            mouseDownNode = n;
            Viz.startDrag(n);
            ev.preventDefault();
        }
    });

    canvas.addEventListener('mousemove', (ev) => {
        const rect = canvas.getBoundingClientRect();
        const x = ev.clientX - rect.left, y = ev.clientY - rect.top;

        if (Viz.isDragging()) {
            Viz.updateDrag(x, y);
            hideTooltip();
        } else {
            const n = Viz.findClosest(x, y);
            if (n && Math.hypot(n.x - x, n.y - y) < 24) {
                canvas.style.cursor = 'grab';
                showTooltip(`<strong>Doc ${n.id}</strong><div style="margin-top:6px">${escapeHtml(n.doc.text)}</div>`, ev.clientX, ev.clientY);
                details.innerHTML = `<strong>Doc ${n.id}</strong><div style="margin-top:6px">${escapeHtml(n.doc.text)}</div><div style="margin-top:8px;color:var(--muted)">Vector dims: ${n.doc.vector.length}</div>`;
            } else {
                canvas.style.cursor = 'crosshair';
                hideTooltip();
            }
        }
    });

    canvas.addEventListener('mouseup', (ev) => {
        if (Viz.isDragging()) {
            Viz.stopDrag();
            ev.preventDefault();
        }
    });

    canvas.addEventListener('mouseleave', () => {
        hideTooltip();
        if (Viz.isDragging()) {
            Viz.stopDrag();
        }
    });

    canvas.addEventListener('click', (ev) => {
        if (mouseDownNode) {
            const rect = canvas.getBoundingClientRect();
            const x = ev.clientX - rect.left, y = ev.clientY - rect.top;
            // Only treat as click if not dragged far
            if (Math.hypot(mouseDownNode.x - x, mouseDownNode.y - y) < 5) {
                const n = mouseDownNode;
                details.innerHTML = `<strong>Doc ${n.id}</strong><div style="margin-top:6px">${escapeHtml(n.doc.text)}</div><pre style="margin-top:8px;color:var(--muted);font-size:0.8rem">Vector: [${n.doc.vector.slice(0, 10).map(v => v.toFixed(3)).join(', ')}${n.doc.vector.length > 10 ? ', ...' : ''}]</pre>`;
            }
            mouseDownNode = null;
        }
    });

    // small helper
    function escapeHtml(s) { return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'); }

    // initial instruction
    details.innerHTML = '<div class="empty-state"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><p>Hover over a node to see details</p></div>';

    // Refresh count on load
    refreshCount();
});
