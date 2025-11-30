# VectorDB Pro - Client-Side Semantic Search Engine

A lightweight, browser-based vector database that demonstrates semantic search using Term Frequency embeddings and cosine similarity. Built entirely with vanilla JavaScript.

## What It Does

This application converts text documents into numerical vectors and enables semantic search to find similar content. Documents are visualized in a 2D vector space where similar documents cluster together. The entire system runs in your browser with no backend required.

## Core Features

- Text vectorization using Term Frequency with L2 normalization
- Semantic search via cosine similarity
- Real-time 2D visualization of high-dimensional vectors
- File upload support for PDF, TXT, and MD formats
- Interactive canvas with draggable nodes
- Demo dataset with AI/ML educational content

## How It Works

1. Documents are tokenized into words and converted to term-frequency vectors
2. A global vocabulary is built across all documents
3. Vectors are L2-normalized for efficient similarity computation
4. Search queries are vectorized and compared using dot product (cosine similarity)
5. High-dimensional vectors are projected to 2D for visualization using random projection

## Running the Application

The application needs to be served through a web server due to PDF.js CORS requirements.

### Python HTTP Server

```bash
python -m http.server 8000
```

Then navigate to `http://localhost:8000/index.html`

### Node.js HTTP Server

```bash
npm install -g http-server
http-server -p 8000
```

Then navigate to `http://localhost:8000/index.html`

### VS Code Live Server

Install the Live Server extension, right-click `index.html`, and select "Open with Live Server"

### Direct Open (Limited Functionality)

```powershell
Start-Process "index.html"
```

Note: PDF uploads may not work without a proper server.

## Usage

**Add Documents**: Type text in the input area or upload PDF/TXT/MD files via drag-and-drop or file picker

**Load Demo**: Click "Load Demo" to populate with 15 sample documents about AI and machine learning

**Search**: Enter a query and press Enter or click Search to find similar documents ranked by similarity score

**Interact**: Hover over nodes to see details, click for full content, drag nodes to explore the vector space

## Technical Details

**Embedding**: Term Frequency vectors with L2 normalization

**Similarity Metric**: Cosine similarity (dot product of normalized vectors)

**Projection**: Random projection for dimensionality reduction to 2D

**Search**: Linear scan with top-K retrieval

**PDF Processing**: PDF.js for client-side text extraction

## Project Structure

```
├── index.html          # Main application interface
├── app.js             # Core logic (indexing, search, visualization)
├── style.css          # Styling and animations
├── test-document.txt  # Sample test document
└── README.md          # This file
```

## Browser Requirements

Requires a modern browser with ES6+ support, Canvas API, FileReader API, and async/await. Tested on Chrome, Firefox, and Edge.

## Limitations

- All data is in-memory (no persistence)
- Linear search algorithm (O(n) complexity)
- Simple TF vectors without IDF weighting
- No approximate nearest neighbor indexing
- Memory constrained by browser limits

## Educational Purpose

Demonstrates fundamental concepts in information retrieval and vector databases including document vectorization, similarity search, vector space visualization, and client-side text processing.
