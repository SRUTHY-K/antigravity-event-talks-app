import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    try:
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
    except Exception as e:
        return jsonify({'error': f'Failed to fetch feed: {str(e)}'}), 500
    
    try:
        root = ET.fromstring(response.content)
        # Atom namespace mapping
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title_el = entry.find('atom:title', ns)
            id_el = entry.find('atom:id', ns)
            updated_el = entry.find('atom:updated', ns)
            link_el = entry.find('atom:link', ns)
            content_el = entry.find('atom:content', ns)
            
            title = title_el.text if title_el is not None else ''
            entry_id = id_el.text if id_el is not None else ''
            updated = updated_el.text if updated_el is not None else ''
            link = link_el.get('href') if link_el is not None else ''
            content = content_el.text if content_el is not None else ''
            
            entries.append({
                'title': title,
                'id': entry_id,
                'updated': updated,
                'link': link,
                'content': content
            })
            
        return jsonify({'entries': entries})
    except Exception as e:
        return jsonify({'error': f'Failed to parse feed: {str(e)}'}), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
