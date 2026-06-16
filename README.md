# BigQuery Release Notes Dashboard & Tweet Composer

A web application built using Python Flask, HTML5, Vanilla CSS, and JavaScript. The application retrieves Google Cloud's official BigQuery release notes via their Atom feed, parses them, organizes updates chronologically, and categorizes them (e.g. Features, Issues, Changes, Deprecations) for quick discovery. It also integrates a premium Twitter/X share utility letting users compose, edit, and post tweets about specific or grouped BigQuery updates.

## Features

- **Automated RSS Feed Parser**: Dynamically requests and processes Google's Atom feed at start and on-demand.
- **Granular Update Parsing**: Splits bulk daily feed items into individual updates (e.g. a separate card for every feature and issue) for targeted reading.
- **Premium Glassmorphic UI**: Sleek dark slate layout with floating background gradients, animated elements, and responsive designs.
- **Search & Filters**: Multi-stage clientside searches matching categories, contents, and title dates, with fast date filters (Last 7/30/90 Days).
- **Tweet Composer Modal**: A custom Twitter/X web composer displaying a live 280-character countdown progress ring, allowing developers to review and polish the formatted tweet before posting.
- **Batch Selection**: Select multiple cards to draft a digest style list-tweet summarizing several BigQuery features or issues at once.
- **Offline copy utilities**: Direct clipboard copies, loading skeleton screens, dynamic error statuses, and modern feedback toast alerts.

## Installation & Running

1. **Prerequisites**: Python 3.12+
2. **Setup virtual environment**:
   ```bash
   python -m venv venv
   ```
3. **Activate virtual environment**:
   - Windows (PowerShell):
     ```powershell
     .\venv\Scripts\Activate.ps1
     ```
   - Linux/macOS:
     ```bash
     source venv/bin/activate
     ```
4. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```
5. **Run the server**:
   ```bash
   python app.py
   ```
6. **Open in browser**: Navigate to `http://127.0.0.1:5000`
