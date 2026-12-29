"""Build a local, version-specific index on stdout. No network or stored document copy."""
import hashlib
import json
import sys
from pathlib import Path

import fitz

source = Path(__file__).resolve().parents[1] / "Copy of Alumnx-AI-Labs-Overview.pdf"
doc = fitz.open(source)
sections = []
def emit(page, key, heading, lines):
    sections.append(dict(page=page, id=key, heading=heading, text=" ".join(lines)))

def split(lines, prefix):
    i = next(i for i, s in enumerate(lines) if s.startswith(prefix))
    return lines[:i], lines[i:]

if len(doc) != 17:
    raise ValueError("The overview changed. Review its headings and tables before reindexing.")

# Index company information, programs, careers, projects and alumni.
for page in range(2,16):
    lines = [" ".join(s.replace("\u200b","").split()) for s in doc[page-1].get_text().splitlines() if s.strip()]
    if not lines[0].startswith("ALUMNX") or not lines[-1].endswith(f"Page {page}"):
        raise ValueError(f"Inspect header and footer on page {page}")
    rows = lines[1:-1]
    if page == 2:
        intro, _ = split(rows, "What we do")
        applied = split(rows, "Applied AI projects")[1]
        emit(page, "company", "Alumnx AI Labs", intro + applied)
    elif page == 4:
        bio, _ = split(rows, "His role in every program")
        emit(page, "founder", "Founder background", bio)
    elif page == 5:
        fees, rest = split(rows, "3.1 ")
        overview, schedule = split(rest, "How the week works")
        start = fees.index("AI FDE Accelerator (Standard)")
        base, second = split(fees[start:], "AI FDE Accelerator with")
        placement, mentorship = split(second, "Personalised AI Mentorship")
        records = []
        for row in (base, placement, mentorship):
            name, amount = split(row, "₹")
            records.append("Program and audience | " + " ".join(name) + " | Fee per participant | " + " ".join(amount))
        emit(page,"fees","Program fees and eligibility",records)
        emit(page,"accelerator","AI FDE Accelerator dates and prerequisites",overview)
        emit(page,"schedule","Accelerator schedule",schedule)
    elif page == 7:
        skills, rest = split(rows, "The two plans")
        plans, mentorship = split(rest, "3.2 ")
        table, note = split(plans, "An honest note")
        body = table[table.index("Full 6-week live curriculum and daily live sessions"):]
        if len(body) != 21 or any(x not in ("Yes","No") for i,x in enumerate(body) if i%3):
            raise ValueError("Review the plan comparison columns")
        records = [f"{feature} | Standard = {a} | Placement Support = {b}."
                   for feature,a,b in zip(body[::3],body[1::3],body[2::3])]
        emit(page,"outcomes","Accelerator learning outcomes",skills)
        emit(page,"plans","Plan comparison and job guarantee",records + note)
        emit(page,"mentoring","Personalised mentorship",mentorship)
    elif page == 8:
        first, second = split(rows,"3.3 ")
        emit(page,"mentoring-audience","Personalised mentorship audience",first)
        emit(page,"training","Practical projects and placement support",second)
    elif page == 13:
        first, second = split(rows,"5.3 ")
        emit(page,"research","Research Q&A",first)
        emit(page,"industry","Trading and computer vision",second)
    elif page == 14:
        first, second = split(rows,"5.6 ")
        emit(page,"drone","Autonomous drone",first)
        emit(page,"stories","Alumni success stories",second)
    else:
        key,heading={
            3:("contact","Activities and contact"),6:("curriculum","Accelerator curriculum"),
            9:("roles","AI and ML career roles"),10:("portfolio","Projects and interview preparation"),
            11:("career","Career advice"),12:("clinic","Pet clinic and other projects"),
            15:("stories-more","Alumni outcomes")
        }[page]
        emit(page,key,heading,rows)

data = dict(sha256=hashlib.sha256(source.read_bytes()).hexdigest(), sections=sections)
if "--write" in sys.argv:
    target = source.parent / "private" / "knowledge.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(data), encoding="utf-8")
    print(f"Indexed {len(sections)} sections")
else:
    json.dump(data,sys.stdout)
