"""Refresh src/prices.json from Iowa's public list of what stores pay for each bottle (750 ml). Run: python3 tools/prices.py [downloaded rows.json]"""
import io, json, os, sys, urllib.request, zipfile

SOURCE = 'https://idh-be.iowa.gov/api/v1/datasets/1029/rows.json'
BOTTLES = {
    '18006': 'Buffalo Trace', '17766': 'Eagle Rare 10', '16850': 'Blanton’s', '21986': 'Weller Special Reserve', '22036': 'Weller Antique 107',
    '21602': 'E.H. Taylor Small Batch', '19476': 'Maker’s Mark', '19066': 'Jim Beam', '26826': 'Jack Daniel’s Old No. 7', '22215': 'Woodford Reserve',
    '17086': 'Bulleit Bourbon', '22156': 'Wild Turkey 101', '19226': 'Knob Creek', '15626': 'Jameson', '11296': 'Crown Royal', '10807': 'Crown Royal Regal Apple',
    '18352': 'Four Roses Bourbon', '18348': 'Four Roses Small Batch', '20366': 'Old Forester 86', '17916': 'Elijah Craig Small Batch',
    '17956': 'Evan Williams Black', '16096': 'Evan Williams Bottled in Bond', '18859': 'Larceny Small Batch', '16676': 'Basil Hayden',
    '16562': 'Angel’s Envy', '17206': 'Cedar Ridge Bourbon', '27125': 'Templeton Rye 6 Year', '27040': 'High West Double Rye', '15856': 'Redbreast 12',
    '15982': 'Suntory Toki', '5036': 'Glenlivet 12', '5006': 'Glenfiddich 12', '5486': 'Macallan 12 Sherry Oak', '5326': 'Johnnie Walker Black',
    '5329': 'Johnnie Walker Blue', '5430': 'Lagavulin 16'}
raw = open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else urllib.request.urlopen(SOURCE, timeout=120).read()
z = zipfile.ZipFile(io.BytesIO(raw))
rows = [json.loads(l) for l in z.read(z.namelist()[0]).decode().splitlines() if l.strip()]
latest = max(r['report_as_of'] for r in rows)
price = {r['item_no']: r['state_bottle_retail'] for r in rows if r['report_as_of'] == latest and r['bottle_volume_ml'] == 750}
missing = [n for i, n in BOTTLES.items() if i not in price]
out = {'date': latest, 'list': [[n, price[i]] for i, n in BOTTLES.items() if i in price]}
path = os.path.join(os.path.dirname(__file__), '..', 'src', 'prices.json')
json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False)
print(latest, len(out['list']), 'bottles; missing:', missing)
