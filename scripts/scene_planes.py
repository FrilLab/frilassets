"""Original SVG backgrounds and transparent actors. Run from the repository root."""
from pathlib import Path
import hashlib
import json


def box(x,y,w,h,c,r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{c}"/>'


def dot(x,y,r,c):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>'


def shape(d,c):
    return f'<path d="{d}" fill="{c}"/>'


def line(d,c,w):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round"/>'


def write(slug,desc,tags,a,b,art,w=600,h=1000):
    path=Path('images')/slug
    path.mkdir(exist_ok=True)
    grad=f'<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient></defs>'
    data=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n{grad}\n{art}\n</svg>\n'.encode()
    file='scene.svg'
    (path/file).write_bytes(data)
    meta=dict(schemaVersion=1,id='image/'+slug,name=slug.replace('-',' ').title(),description=desc,
              type='image',category='backgrounds' if h==1000 else 'illustrations',version='0.1.0',
              tags=tags.split(),status='draft',creationMethods=['ai-assisted','procedural'],aiAssisted=True,
              assetLicenseFiles=[file],assetLicense='LicenseRef-LocalProduction',files=dict(deliverables=[file]),
              specifications=dict(format='SVG',width=w,height=h),
              integrity={file:dict(sha256=hashlib.sha256(data).hexdigest(),size=len(data))},
              provenance=[dict(type='original-vector-svg',thirdPartyContent=False,
                               notes='Original code and artwork by Codex GPT-6. See scripts/scene_planes.py and docs/scene-planes.md for sourcing and anchors.')],
              validation=dict(rightsReview=False))
    (path/'manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
    print(slug,len(data))


ink='#102438'
paper='#fff3ce'
g='url(#g)'


def skyline(y,c):
    art=''
    for i in range(17):
        x=39*i-18
        h=41+(i*73)%132
        art+=box(x,y-h,40,h,c)+box(x+4,y-h-7,16,8,c)
        for j in range(1,h//18):
            if (i+j)%3:
                art+=box(x+9,y-h+16*j,11,5,'#ffe2a3')
    return art


def plant(x,y,k):
    a=''
    for i in range(-2,3):
        a+=f'<g transform="rotate({i*31})">'+shape('M0 0Q-53-58 0-126Q51-45 0 0',['#116451','#418a64','#8aba70'][i%3])+line('M0 0V-87','#22644a',3)+'</g>'
    return f'<g transform="translate({x} {y}) scale({k})">'+a+shape('M-56-5H56L42 88H-42Z','#c75737')+box(-58,-6,116,16,'#fa9562',4)+'</g>'


sky=box(0,0,600,540,g)+dot(423,284,76,'#fff1bc')
sky+=shape('M0 361L82 314 182 369 301 308 384 358 529 302 600 335V551H0Z','#ad7880')
sky+=skyline(496,'#62566c')+box(0,468,600,532,'#565167')
sky+=shape('M0 486L270 473 0 712ZM600 486L330 473 600 712Z','#31485a')
for i in (-3,-1,1,3):
    sky+=shape(f'M{300+16*i} 474L{300+179*i} 1000h24L{302+16*i} 474Z','#ffe7c0')
for x in [20,175,409,564]:
    sky+=box(x,375,16,139,ink)+box(x-7,428,30,79,'#f4bb73',3)+box(x-5,432,26,37,ink,2)
    sky+=box(x-18,505,52,17,'#ffcf8f',4)
sky+=box(0,359,600,51,ink)+box(0,349,600,11,'#fbd8a0')+box(0,408,600,7,'#95a7ac')
for x in (102,300,496):
    sky+=box(x-37,366,74,37,'#166459',6)+line(f'M{x-12} 382l12 10 12-10M{x} 374v17','#8ef7a9',5)
write('sunset-tollway','Sunset skyline, toll booths and three converging lanes.','road travel vehicle highway','#497aaa','#ffb37b',sky)

loft=box(0,0,600,1000,g)+dot(411,211,94,paper)+skyline(479,'#7d9e9c')
loft+=box(0,423,600,236,'#b6b5a1')
for x in [5,161,491]:
    loft+=box(x,0,16,445,'#374d58')+box(x+15,0,6,445,'#ffedc7')
loft+=box(0,413,600,18,'#2b4b58')+box(0,431,600,13,paper)+box(0,171,600,15,'#2b4b58')
loft+=box(0,571,600,429,'#bf7651')+box(0,571,600,145,'#efb778')+box(0,713,600,12,'#704736')
loft+=shape('M0 445H181L447 714H198ZM225 445H316L593 714H492Z','#fff4ca65')
loft+=plant(54,532,.88)+box(493,539,122,28,'#275962',4)+box(482,518,103,21,'#e38145',4)
loft+=line('M538 0V219',ink,5)+dot(538,262,24,paper)+shape('M470 259Q538 132 606 259Z','#1b4653')
write('loft-workbench','Studio window, plant, pendant and warm workbench.','office desk work computer','#70bdc7','#fce3ad',loft)

hall=box(0,0,600,1000,g)
for side in ('','translate(600 0) scale(-1 1)'):
    hall+=f'<g transform="{side}">'
    for i in range(5):
        x=300-320*.69**i
        w=(300-x)*.287
        y=458-(300-x)*1.12
        h=2.24*(300-x)
        hall+=box(x,y,w,h,ink)+box(x+1,y,3,h,'#6086a6')
        for j in range(15):
            yy=y+(j+.5)*h/16
            hall+=box(x+6,yy,w-8,h/19,'#203c58',2)+box(x+8,yy+3,w*.39,2,'#59829a')
            hall+=dot(x+w*.82,yy+h/38,w*.035,'#63ecbc' if j%4 else '#ffb262')
    hall+=line('M-10 910L275 491M53 0L276 418','#42c6ef',5)+line('M92 1000L283 505','#456884',3)+'</g>'
for i in range(6):
    w=231*.69**i
    hall+=box(300-w/2,454-w*1.86,w,w*.08,'#b2edff',6)
write('compute-aisle','Perspective aisle of server racks with lit bays.','cloud server data network','#28466b','#081326',hall)

dawn=box(0,0,600,1000,g)
for i in range(111):
    dawn+=dot(i*179%600,i*i*71%740,1+i%3*.3,'#d6edff')
dawn+=dot(272,1122,575,'#5ac4ff')+dot(272,1122,566,'#daf8ff')+dot(272,1122,558,'#275699')
dawn+=shape('M0 662Q104 579 222 589L175 639 81 654 166 718 114 762 0 740ZM600 710L386 633 319 710 421 770 435 838 562 782 600 805Z','#419d97')
for i in range(4):
    dawn+=line(f'M-40 {724+i*68}q200-134 400-67t310-17','#a6eaff88',10+i*3)
write('earth-limb','Layered planetary horizon with banded clouds, illustrative geography.','space orbit satellite astronomy','#0b1433','#34397b',dawn)

store=box(0,0,600,1000,g)
for j in range(4):
    y=104+j*155
    for i in range(6):
        x=i*103-37*(j%2)
        h=71+(i*23+j*34)%66
        store+=box(x,y+140-h,96,h,['#cc824c','#eeaf68','#c08153'][(i+j)%3],3)+box(x+37,y+140-h,20,36,paper)+box(x+14,y+103,35,22,'#fff4cf')
    store+=box(0,y+139,600,14,'#26777a')
for i in range(3):
    store+=box(31+i*250,0,14,721,'#234455')
store+=box(0,700,600,300,'#2e4853')
for i in range(16):
    store+=box(i*41-19,708,36,151,'#61838b',13)
store+=box(0,865,600,18,'#ffc655')
write('packing-line','Shipping cartons on warehouse shelving behind a roller conveyor.','warehouse delivery package logistics','#6a5258','#362e45',store)

street=box(0,0,600,1000,g)+dot(451,255,82,paper)+skyline(516,'#505586')
street+=box(0,514,600,486,'#44435b')
for i in range(8):
    street+=shape(f'M{i*82-42} 670h50l-61 109h-74Z','#f8d6b2')
for x in [0,396]:
    street+=box(x,255,220,339,'#7e4b50')+box(x+12,366,191,215,'#173447')
    for j in range(4):
        street+=box(x+17+45*j,372,40,151,'#ffcd8a')
    for i in range(6):
        street+=box(x-6+39*i,293,40,68,'#d45331' if i%2 else '#fff2d6',11)
street+=line('M-10 157Q320 302 610 141',ink,4)
for i in range(11):
    street+=dot(i*57,229-0.00077*(i*57-280)**2,7,paper)
write('market-street','Storefronts, overhead lamps and crosswalk in evening light.','store street shop city','#3e508f','#fa9a79',street)

table=box(0,0,600,1000,g)
for i in range(8):
    table+=line(f'M0 {i*138}h600','#bf8359',2)+line(f'M0 {i*138+4}h600','#f7ca91',2)
table+=shape('M0 0H500L0 582ZM0 672L580 0H600V165L0 856Z','#fff3c756')
table+='<g transform="translate(-56 391) rotate(-14)">'+box(8,10,204,333,'#6c4c4155',6)+box(0,0,204,333,paper,6)
for i in range(11):
    table+=box(8,i*27+28,183,2,'#a3c4c6')
table+=box(144,38,13,236,'#157b78',4)+'</g>'+dot(532,219,99,'#82493766')+dot(523,204,98,'#fff5e0')+dot(523,204,80,'#9c5a34')+dot(526,210,70,'#643925')+plant(485,826,1.1)
write('maple-desktop','Overhead workspace in slanted sunlight with notebook and coffee.','office desk coffee mobile','#f2c68c','#c0835a',table)

hand=shape('M96 363C96 322 83 309 63 276L13 195C-4 163 27 146 49 172L75 201 60 43C56 4 99-4 105 33L118 125C126 99 160 108 164 133C175 116 205 126 209 148C221 136 246 144 251 169L259 214C269 261 241 293 242 332L245 371Z',g)
hand+=shape('M97 331Q90 306 70 281L11 193Q5 183 10 173L65 244Q129 296 242 288L242 342Z','#cb6746')
hand+=shape('M68 40Q67 15 85 16Q98 16 99 42Q89 52 68 40','#ffe0bf')
hand+=line('M118 122l4 34M164 130l3 31M209 147l3 27M76 202q4 18 16 30M72 64l22-3','#c56a48',4)
hand+=shape('M85 310L251 294L262 386H85Z','#ffedc8')+shape('M74 342L264 316L280 440H66Z','#146361')+dot(232,345,10,'#84d8b5')
write('touch-index','Extended index finger and curved resting fingers with cuff. Tip pivot at 83,16.','finger touch tap hand','#ffcf99','#e68b60',hand,280,440)
shell=shape('M49 4H311Q356 4 356 49V673Q356 716 311 716H49Q4 716 4 673V49Q4 4 49 4ZM51 18Q18 18 18 51V669Q18 702 51 702H309Q342 702 342 669V51Q342 18 309 18Z',g)
shell+=box(0,111,6,70,ink,3)+box(354,159,6,94,ink,3)+box(126,28,108,23,ink,12)+dot(219,39,6,'#416283')
write('phone-rim','Hollow portrait device with inset lens and physical controls. Screen inset 18.','phone mobile screen device','#61778e','#071221',shell,360,720)
