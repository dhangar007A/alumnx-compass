"""Rebuild the single-page submission diagram. Use Python with ReportLab and PyMuPDF."""
from pathlib import Path
from math import atan2, cos, sin
from os import environ
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import fitz

OUT = Path(__file__).resolve().parents[1] / 'output' / 'pdf'
OUT.mkdir(parents=True, exist_ok=True)
file = OUT / "Alumnx-Compass-Architecture.pdf"
fonts = Path(environ.get("WINDIR", "C:/Windows")) / "Fonts"
for key, family, fall in [('body','segoeui','DejaVuSans'),('bold','segoeuib','DejaVuSans-Bold'),('mono','consola','DejaVuSansMono')]:
    path = fonts / (family+'.ttf')
    if not path.exists():
        path = Path('/usr/share/fonts/truetype/dejavu') / (fall+'.ttf')
    pdfmetrics.registerFont(TTFont(key,str(path)))
W,H=1200,1130
c=canvas.Canvas(str(file),pagesize=(W,H),invariant=True)
c.setTitle("Alumnx Compass | Proposed agent architecture")
c.setAuthor("Alumnx Compass")
navy='#122B40'
ink='#172F43'
body='#314E60'
light='#D0DFE5'
teal='#006E60'
mint='#9AF2CE'
azure='#2158AB'
muted='#486475'
white='#FFFFFF'
paper='#F6F9FA'
def box(x,y,w,h,fill,stroke=None,r=14):
    c.setFillColor(HexColor(fill))
    c.setLineWidth(1.4)
    if stroke: c.setStrokeColor(HexColor(stroke))
    c.roundRect(x,H-y-h,w,h,r,stroke=int(bool(stroke)),fill=1)
def txt(x,y,s,size=17,color=ink,f='body',maxw=None,right=False):
    w=pdfmetrics.stringWidth(s,f,size)
    if maxw and w>maxw:
        size*=maxw/w
    assert size>=12.4, (s,size)
    c.setFont(f,size)
    c.setFillColor(HexColor(color))
    (c.drawRightString if right else c.drawString)(x,H-y,s)
def line(points,color=muted,width=2,end=True,start=False):
    c.setLineWidth(width)
    c.setStrokeColor(HexColor(color))
    c.setLineJoin(1)
    p=c.beginPath()
    p.moveTo(points[0][0],H-points[0][1])
    for x,y in points[1:]:p.lineTo(x,H-y)
    c.drawPath(p)
    def head(a,b):
        x,y=b
        angle=atan2(y-a[1],x-a[0])
        p=c.beginPath()
        p.moveTo(x,H-y)
        for sign in (1,-1):
            p.lineTo(x-11*cos(angle+sign*.47),H-y+11*sin(angle+sign*.47))
        p.close()
        c.setFillColor(HexColor(color))
        c.drawPath(p,fill=1,stroke=0)
    if end:head(points[-2],points[-1])
    if start:head(points[1],points[0])
def dot(x,y,r=4,color=navy):
    c.setFillColor(HexColor(color))
    c.circle(x,H-y,r,fill=1,stroke=0)
def node(x,y,w,h,label,title,lines,focus=False):
    box(x,y,w,h,navy if focus else white,None if focus else light)
    txt(x+21,y+28,label,14,mint if focus else teal,'bold',w-42)
    txt(x+21,y+59,title,22,white if focus else ink,'bold',w-42)
    for i,s in enumerate(lines):
        txt(x+21,y+87+i*23,s,16.5,'#E1EBF1' if focus else body,'body',w-42)
def branch(x,y,w,tag,title,items,color,bg):
    box(x,y,w,352,white,light)
    box(x+1,y+1,w-2,66,bg,None,13)
    box(x+1,y+46,w-2,22,bg,None,0)
    txt(x+22,y+43,tag,21,color,'bold')
    txt(x+70,y+43,title,23,color,'bold',w-90)
    for i,(t,s1,s2) in enumerate(items):
        yy=y+100+i*89
        if i<2:line([(x+34,yy+10),(x+34,yy+68)],color,1.6)
        dot(x+34,yy-6,14,color)
        txt(x+30,yy-1,str(i+1),14,white,'bold')
        txt(x+64,yy,t,18.5,ink,'bold',w-82)
        for j,s in enumerate((s1,s2)):
            txt(x+64,yy+24+23*j,s,16.5,body,'mono' if s.startswith('search_jobs_') else 'body',w-82)

box(0,0,W,H,paper,r=0)
box(0,0,W,8,teal,r=0)
dot(68,70,28,navy)
p=c.beginPath()
for i,(x,y) in enumerate([(81,50),(74,75),(55,90),(62,65)]):
    (p.lineTo if i else p.moveTo)(x,H-y)
p.close()
c.setFillColor(HexColor(mint))
c.drawPath(p,fill=1,stroke=0)
dot(68,70,4)
txt(112,53,'ALUMNX AI LABS     /     FDE TALENT HUNT',14,teal,'bold')
txt(110,97,'Alumnx Compass',41,navy,'bold')
txt(1160,53,'PROPOSED AGENT ARCHITECTURE     /     01',14,teal,'bold',right=True)
txt(1160,90,'One chat for program advice and job discovery',22,body,'body',right=True)
node(40,131,306,156,'01    /    LEARNER','WhatsApp-style chat',[
    'Ask a question, attach a PDF or','Word resume, or refine a search.','Return to a saved conversation.'])
node(399,131,402,156,'02    /    TYPESCRIPT API + GEMINI','Conversation agent',[
    'Check ownership and restore context.','Choose one or both paths below.','Ask a follow-up if the goal is unclear.'],True)
node(854,131,306,156,'03    /    POSTGRESQL','Private memory',[
    'Store messages, active topic and','confirmed preferences per user.','Discard raw uploads after parsing.'])
line([(346,208),(399,208)],start=True)
line([(801,208),(854,208)],start=True)
line([(600,287),(600,316)],end=False)
for dest,color in [(311,teal),(889,azure)]:
    line([(600,316),(dest,316),(dest,345)],color)
dot(600,316)
branch(40,345,542,'A','Answer a program question',[
    ('Find the relevant source','Search the versioned Alumnx knowledge base.','Keep table headers with each plan and fee.'),
    ('Build an answer from evidence','Use exact fields for fees and dates. Gemini selects','supporting passages for open questions.'),
    ('Check the claim','Link each fact to its section. Flag conflicting dates','or say when the source has no answer.')
],teal,'#E0F4EC')
branch(618,345,542,'B','Find jobs that fit',[
    ('Prepare a profile or keyword','Extract skills, experience and qualifications locally.','Let the user edit what goes to Alumnx Jobs.'),
    ('Call only two read-only MCP tools','search_jobs_by_resume','search_jobs_by_keyword'),
    ('Rank the portal results','Remove duplicates, apply required filters and compare','skills, role and experience. Keep the original links.')
],azure,'#E6EEFF')
for dest,color in [(311,teal),(889,azure)]:
    line([(dest,697),(dest,725),(600,725)],color,end=False)
dot(600,725)
line([(600,725),(600,752)])
box(40,752,1120,106,navy)
txt(63,781,'04    /    RETURN TO CHAT',14,mint,'bold')
txt(63,817,'Show the evidence',24,white,'bold')
line([(332,773),(332,837)],'#466079',1.4,False)
txt(356,793,'Show the cited answer or job cards with matching skills, gaps and original links.',18,white,'bold',775)
txt(356,824,'If a search fails, keep the conversation and offer a retry. Keep partial results clearly labelled.',16.5,'#E1EBF1','body',775)
line([(215,858),(215,902)])
line([(600,858),(600,902)])
node(40,902,337,148,'05    /    PER RESPONSE','Feedback',[
    'Happy, neutral or not happy.','If unrated, infer sentiment from','context. Preserve the source label.'])
node(431,902,337,148,'06    /    EVERY MODEL CALL','Usage ledger',[
    'Record stage, model, input, output,','thinking tokens and estimated cost.','Sum by message and conversation.'])
node(822,902,338,148,'07    /    RESTRICTED VIEW','Analytics dashboard',[
    'Review topics, costs and trends.','Separate human ratings from AI','estimates. Inspect a single chat.'])
line([(768,976),(822,976)])
line([(208,1050),(208,1073),(987,1073),(987,1050)])
txt(40,1108,'DEPLOYMENT',13,teal,'bold')
txt(154,1108,'React + Vite   /   Node.js + Fastify   /   PostgreSQL',15,muted,'body')
txt(1160,1108,'API key and personal MCP URL stay on the server.',15,muted,'body',right=True)
c.showPage()
c.save()
with fitz.open(file) as pdf:
    pdf[0].get_pixmap(matrix=fitz.Matrix(2,2)).save(file.with_suffix('.png'))
