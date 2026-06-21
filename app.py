import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Cache configuration
CACHE_DURATION = 3600  # 1 hour in seconds
cache = {
    'data': None,
    'timestamp': 0
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_and_parse_html(html_content, date_str, iso_date, link):
    """
    Parses HTML content of an entry to extract individual updates.
    Many entries contain multiple updates starting with <h3> headings (e.g., Feature, Announcement, Issue).
    We split them so the user can select and tweet about specific updates.
    """
    if not html_content:
        return []
    
    soup = BeautifulSoup(html_content, 'html.parser')
    updates = []
    
    current_type = "Update"
    current_html_parts = []
    
    # Iterate through direct children to split by headings
    for child in soup.children:
        # If we hit a heading, save the previous section if it has content
        if child.name in ['h2', 'h3', 'h4']:
            if current_html_parts:
                html_text = "".join(str(c) for c in current_html_parts).strip()
                # Use BS4 to strip tags and get clean plain text
                plain_text = BeautifulSoup(html_text, 'html.parser').get_text().strip()
                # Remove extra spaces/newlines
                plain_text = " ".join(plain_text.split())
                
                updates.append({
                    'date': date_str,
                    'iso_date': iso_date,
                    'link': link,
                    'type': current_type,
                    'html_content': html_text,
                    'plain_text': plain_text
                })
            
            current_type = child.get_text().strip()
            current_html_parts = []
        else:
            if str(child).strip():
                current_html_parts.append(child)
                
    # Append the final section
    if current_html_parts:
        html_text = "".join(str(c) for c in current_html_parts).strip()
        plain_text = BeautifulSoup(html_text, 'html.parser').get_text().strip()
        plain_text = " ".join(plain_text.split())
        
        updates.append({
            'date': date_str,
            'iso_date': iso_date,
            'link': link,
            'type': current_type,
            'html_content': html_text,
            'plain_text': plain_text
        })
        
    # If there were no headings but we have content, treat the whole thing as one update
    if not updates and html_content.strip():
        plain_text = soup.get_text().strip()
        plain_text = " ".join(plain_text.split())
        updates.append({
            'date': date_str,
            'iso_date': iso_date,
            'link': link,
            'type': 'Update',
            'html_content': html_content,
            'plain_text': plain_text
        })
        
    return updates

def fetch_and_parse_feed():
    """
    Fetches the BigQuery Release Notes RSS/Atom feed and parses it.
    """
    response = requests.get(FEED_URL, timeout=15)
    response.raise_for_status()
    
    # Parse the XML
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    feed_title = root.find('atom:title', ns)
    feed_title_text = feed_title.text if feed_title is not None else "BigQuery Release Notes"
    
    feed_updated = root.find('atom:updated', ns)
    feed_updated_text = feed_updated.text if feed_updated is not None else ""
    
    entries = root.findall('atom:entry', ns)
    all_updates = []
    
    for entry in entries:
        title = entry.find('atom:title', ns)
        date_str = title.text if title is not None else ""
        
        updated = entry.find('atom:updated', ns)
        iso_date = updated.text if updated is not None else ""
        if iso_date:
            # Standardize date format (extract date part)
            iso_date = iso_date.split('T')[0]
            
        link_elem = entry.find('atom:link[@rel="alternate"]', ns)
        link = link_elem.get('href') if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
        
        content_elem = entry.find('atom:content', ns)
        html_content = content_elem.text if content_elem is not None else ""
        
        entry_updates = clean_and_parse_html(html_content, date_str, iso_date, link)
        all_updates.extend(entry_updates)
        
    # Generate unique IDs for all updates
    for idx, update in enumerate(all_updates):
        update['id'] = f"update_{idx}_{update['iso_date']}"
        
    return {
        'title': feed_title_text,
        'feed_updated': feed_updated_text,
        'last_fetched': time.strftime('%Y-%m-%d %H:%M:%S UTC', time.gmtime()),
        'updates': all_updates
    }

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    global cache
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    # Check if cache is expired or if a refresh is forced
    if (force_refresh or 
        cache['data'] is None or 
        (current_time - cache['timestamp']) > CACHE_DURATION):
        try:
            feed_data = fetch_and_parse_feed()
            cache['data'] = feed_data
            cache['timestamp'] = current_time
            return jsonify({
                'success': True,
                'cached': False,
                'data': feed_data
            })
        except Exception as e:
            # If fetch fails and we have cached data, return the cache with a warning
            if cache['data'] is not None:
                return jsonify({
                    'success': True,
                    'cached': True,
                    'error': f"Failed to refresh: {str(e)}. Displaying cached data.",
                    'data': cache['data']
                })
            else:
                return jsonify({
                    'success': False,
                    'error': f"Failed to fetch release notes: {str(e)}"
                }), 500
    
    return jsonify({
        'success': True,
        'cached': True,
        'data': cache['data']
    })

if __name__ == '__main__':
    app.run(debug=True, port=8080)
