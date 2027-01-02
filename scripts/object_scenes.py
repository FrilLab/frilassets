"""Build the self-contained two-layer vector pack. Standard library only."""
from pathlib import Path
import hashlib
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
INK, PAPER, BLUE, ICE, TEAL, GOLD, RED, SHADE = (
    '#122b47', '#fff8e9', '#407dca', '#bbdcf5', '#50d2b2', '#ffbc53', '#ff7667', '#28617f'
)
members = []
files = {}

def path(d, color='none', stroke=INK, weight=4):
    return f'<path d="{d}" fill="{color}" stroke="{stroke}" stroke-width="{weight}"/>'

def box(x,y,w,h,color=PAPER,r=7,stroke=INK):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}" stroke="{stroke}" stroke-width="4"/>'

def disc(x,y,r,color=PAPER,stroke=INK):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" stroke="{stroke}" stroke-width="4"/>'

def mark(slug, tags, base, detail):
    name=slug.replace('-',' ').title()
    buf=(f'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" stroke-linecap="round" stroke-linejoin="round">\n'
         f'  <g id="base">{base}</g>\n  <g id="detail">{detail}</g>\n</svg>\n').encode()
    assert len(ET.fromstring(buf))==2
    filename=slug+'.svg'
    out=ROOT/'icons'/slug
    out.mkdir(exist_ok=True)
    (out/'icon.svg').write_bytes(buf)
    files[filename]={'sha256':hashlib.sha256(buf).hexdigest(),'size':len(buf)}
    members.append({'id':'icon/'+slug,'name':name,'file':filename,'tags':tags.split(),
                    'description':name+' with independently addressable base and detail layers.'})

def seal(x,y,ok):
    return disc(x,y,29,TEAL if ok else RED)+path(
        f'M{x-13} {y}l9 10 17-20' if ok else f'M{x-10} {y-10}l20 20m0-20-20 20','none',INK,6)

def file():
    return path('M27 12H94L126 44V141H27Z',PAPER)+path('M94 12V44H126',ICE)+path('M45 63H101M45 80H91M45 97H70','none',SHADE,6)

def screen():
    return box(12,24,135,102,ICE,12)+path('M15 49H145')+disc(29,36,3,RED,RED)+disc(43,36,3,GOLD,GOLD)

mark('guard-timer','security timer recovery',
     path('M75 12Q103 31 134 34V71Q131 117 75 144Q19 117 16 71V34Q47 31 75 12Z',TEAL)
     +path('M75 28V125Q119 101 119 68V46Q99 42 75 28Z',ICE,'none')
     +path('M42 70L59 87L96 50','none',INK,9),
     disc(112,110,36,PAPER)+path('M112 89V110L126 120','none',RED,7))
mark('impostor-badge','identity fraud profile',
     box(16,34,127,95,PAPER,11)+box(58,12,43,37,BLUE,6)+box(69,20,21,6,ICE,2,'none')
     +disc(52,76,14,TEAL)+path('M28 112Q49 73 76 112Z',TEAL)+path('M87 70H126M87 85H110'),
     seal(115,113,False))
mark('broken-trust','certificate warning document',
     file()+path('M45 35H72','none',BLUE,8),
     path('M109 72L149 141H69Z',GOLD)+path('M109 96V114','none',INK,7)+disc(109,127,2,INK))
mark('access-key','access key credentials',
     box(22,27,94,98,BLUE,13)+box(33,38,72,76,ICE,9)+path('M46 58H91M46 75H78','none',SHADE,6),
     path('M85 103L41 103V123H53V115H63V123H73V115H85A32 32 0 1 0 85 103Z',GOLD)
     +disc(126,109,8,PAPER))
mark('team-circle','collaboration teams community',
     disc(80,82,54,BLUE)+disc(80,82,39,ICE)+path('M42 100L80 40L118 100Z','none',SHADE,6),
     ''.join(disc(x,y,15,col)+box(x-24,y+15,48,22,col,10) for x,y,col in [(80,28,TEAL),(35,102,GOLD),(125,102,RED)]))
mark('echo-speaker','speaker echo translation',
     box(13,56,48,52,BLUE,10)+path('M42 56L89 22V139L42 106Z',GOLD)
     +path('M58 57L76 44','none',PAPER,7),
     path('M105 60Q125 80 105 100M121 41Q158 80 121 119','none',TEAL,9))
mark('meter-dial','measurement cost usage',
     path('M13 117A67 67 0 1 1 147 117Z',PAPER)+path('M30 103A50 50 0 0 1 69 47','none',TEAL,12)
     +path('M89 47A50 50 0 0 1 130 103','none',RED,12)+box(44,116,72,19,BLUE),
     path('M73 98L109 63L86 105Z',INK)+disc(80,103,12,GOLD))
mark('condensed-notes','summary text document',
     box(17,20,99,112,BLUE)+box(30,11,98,109,PAPER)+path('M47 32H109M47 47H97M47 62H106M47 77H86','none',SHADE,5),
     box(58,77,92,66,TEAL,11)+path('M75 95H130M75 110H118M75 125H107','none',INK,5))
mark('crushed-parcel','shipping damage package',
     path('M15 49L84 17L148 49V119L82 149L15 117L25 87L17 78L38 62Z',GOLD)
     +path('M82 149V79L148 49V119Z','#cc7443')+path('M15 49L84 17L148 49L82 79Z','#ffe0a2')
     +path('M40 37L102 70V90L118 83V63L56 30Z',PAPER),
     path('M15 96L39 72L57 79M17 61L6 55M28 79L8 84','none',RED,6))
mark('web-index','search page discovery',
     screen()+box(27,65,44,43,BLUE)+path('M38 96L48 80L62 96Z',GOLD,'none')+path('M85 66H127M85 81H109'),
     disc(105,101,26,TEAL)+path('M125 121L146 142','none',BLUE,12)+path('M92 98Q94 90 102 89','none',PAPER,5))
mark('repo-drawer','repository storage branches',
     box(23,12,111,134,BLUE,11)+box(33,23,91,47,ICE)+box(33,82,91,49,PAPER)
     +path('M66 37H91M66 97H91','none',SHADE,6),
     disc(114,99,34,TEAL)+path('M103 83V114M103 103Q126 103 126 86')+disc(103,84,4,PAPER)+disc(126,85,4,PAPER)+disc(103,115,4,PAPER))
mark('layer-bundle','shared code layer',
     path('M11 106L79 74L148 106L79 139Z',BLUE)+path('M11 79L79 47L148 79L79 112Z',ICE),
     path('M11 52L79 20L148 52L79 85Z',TEAL)+path('M62 43L46 52L62 60M98 43L114 52L98 60M86 39L73 64'))
mark('queue-stop','stop queue jobs',
     ''.join(box(15,y,120,32,col,8)+disc(33,y+16,5,TEAL)+path(f'M51 {y+16}H101') for y,col in [(18,PAPER),(60,ICE),(102,PAPER)]),
     disc(115,111,34,RED)+box(101,97,28,28,PAPER,3))
mark('audit-folder','audit records logs',
     path('M12 37H57L72 51H147V132H12Z',BLUE)+box(37,22,94,97,PAPER)+path('M54 42H109M54 58H93')
     +path('M11 71H147L135 139H23Z',GOLD),
     seal(107,105,True))
mark('route-choice','routing classification decisions',
     path('M79 128V72H32V43M79 72H128V43','none',SHADE,9)
     +box(10,15,44,34,TEAL)+box(106,15,44,34,GOLD),
     box(35,91,90,57,PAPER)+path('M38 95L80 126L122 95',ICE))
mark('live-controls','interface slider widget',
     screen()+path('M32 72H126M32 102H126','none',SHADE,7),
     disc(60,72,13,TEAL)+disc(106,102,13,GOLD)+path('M98 118L133 142L136 98Z',PAPER))
mark('texture-block','graphics texture tile',
     path('M12 49L80 13L148 49V112L80 149L12 112Z',BLUE)+path('M80 149V82L148 49V112Z',SHADE)
     +path('M12 49L80 13L148 49L80 82Z',TEAL)+path('M46 32L115 64V130M46 130V65L114 31M12 81L80 116L148 81'),
     path('M40 48L80 28L120 48L80 69Z',GOLD))
mark('ground-antenna','space communication telemetry',
     path('M48 140L69 91H92L111 140Z',ICE)+path('M29 140H133','none',BLUE,11)
     +path('M20 29L126 103Q18 141 20 29Z',PAPER)+path('M38 42L91 43L94 81M61 60L91 43','none',BLUE,5)+disc(91,43,10,GOLD),
     path('M108 34Q124 37 124 54M111 14Q143 20 144 54','none',TEAL,8))
mark('filter-stack','filter records query',
     box(16,15,122,110,ICE,9)+path('M19 46H135M19 77H135M19 101H135M54 17V121')
     +box(25,25,20,11,BLUE,3,'none')+box(64,25,58,11,BLUE,3,'none'),
     path('M58 67H149L115 108V137L92 148V108Z',GOLD))
mark('download-tray','download analytics requests',
     path('M17 84H51L60 103H100L109 84H143V140H17Z',BLUE)+path('M34 122H60','none',PAPER,6)+disc(127,122,6,TEAL),
     path('M65 12H95V54H121L80 94L39 54H65Z',GOLD))

for member in members:
    data=dict(schemaVersion=1, id=member['id'], name=member['name'], type='icon',
              category='interface', version='0.1.0', status='draft',
              assetLicense='LicenseRef-LocalProduction', aiAssisted=True,
              creationMethods=['ai-assisted','procedural'], description=member['description'],
              capabilities=['scalable-vector','transparent-background'], tags=member['tags'],
              files={'deliverables':['icon.svg']}, assetLicenseFiles=['icon.svg'],
              specifications={'width':160,'height':160,'format':'SVG','layers':['base','detail']},
              integrity={'icon.svg':files[member['file']]},
              provenance=[{'type':'original-vector-svg','thirdPartyContent':False,
                           'notes':'Original procedural geometry authored with Codex GPT-6. See scripts/object_scenes.py and docs/object-scenes.md.'}],
              validation={'rightsReview':False})
    folder=ROOT/'icons'/member['id'].split('/')[1]
    (folder/'manifest.json').write_text(json.dumps(data,indent=2)+'\n')
collection=dict(id='object-scenes',name='Object Scenes',
                description='Two-layer pictograms for interfaces, systems and data.',
                members=[m['id'] for m in members])
(ROOT/'collections/object-scenes.json').write_text(json.dumps(collection,indent=2)+'\n')
print(len(files),sum(f['size'] for f in files.values()))
