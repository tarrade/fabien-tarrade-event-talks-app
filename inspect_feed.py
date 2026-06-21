import urllib.request
import xml.etree.ElementTree as ET

url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

try:
    print("Fetching feed...")
    with urllib.request.urlopen(url) as response:
        xml_data = response.read()
    
    print("Parsing feed...")
    root = ET.fromstring(xml_data)
    
    # Atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    print(f"Feed Title: {root.find('atom:title', ns).text}")
    print(f"Feed Updated: {root.find('atom:updated', ns).text}")
    
    entries = root.findall('atom:entry', ns)
    print(f"Total entries: {len(entries)}")
    
    for i, entry in enumerate(entries[:5]):
        title = entry.find('atom:title', ns).text
        updated = entry.find('atom:updated', ns).text
        content_elem = entry.find('atom:content', ns)
        content_type = content_elem.get('type') if content_elem is not None else 'None'
        content = content_elem.text if content_elem is not None else ''
        
        print(f"\n--- Entry {i+1} ---")
        print(f"Title: {title}")
        print(f"Updated: {updated}")
        print(f"Content Type: {content_type}")
        print(f"Content length: {len(content)}")
        print("Content preview:")
        print(content[:500] + ("..." if len(content) > 500 else ""))
except Exception as e:
    print(f"Error: {e}")
