"""The build of a section of learn.routinerun.com, the part every section shares.

A section is a folder with:
  kb/*.toml        facts with no words
  lang/<code>/     every word of the page, one folder per language; the first in LANGS is built into the markup
  web/index.html   the page, with holes: /*{{name}}*/ for scripts and styles, /*{{data}}*/null for the data, <!--{{head}}--> for links
and this folder as core/, a git submodule. The words of core/lang come first, the section's words win.
Python 3.11 or newer, nothing to install.
"""
import functools
import html
import json
import re
import tomllib
from pathlib import Path

CORE = Path(__file__).resolve().parent.parent
SCRIPTS = ["qr", "memory", "text", "vault", "base", "remind", "learn", "marks", "routine", "check", "keep"]     # in this order: each one uses only those before it, and the section's own come after


def toml(path):
    return tomllib.loads(Path(path).read_text(encoding="utf-8"))


def merge(base, over):
    """over wins, tables are joined key by key."""
    out = dict(base)
    for k, v in over.items():
        out[k] = merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) and not plural(v) else v
    return out


def plural(v):
    return isinstance(v, dict) and "other" in v and all(isinstance(x, str) for x in v.values())


def languages(root, order):
    """{lang: {file stem: words}}: core/lang/<lang>/*.toml first, then the section's lang/<lang>/*.toml. page = core + page."""
    out = {}
    for lang in order:
        words = {p.stem: toml(p) for p in sorted((Path(root) / "lang" / lang).glob("*.toml"))}
        core = {}
        for p in sorted((CORE / "lang" / lang).glob("*.toml")):
            core = merge(core, toml(p))
        words["page"] = merge(core, words.get("page", {}))
        out[lang] = words
    return out


def check_words(langs):
    """Every language has every key the first one has. Returns the missing ones, as 'ru: page.check.title'."""
    def keys(d, at=""):
        for k, v in d.items():
            if isinstance(v, dict) and not plural(v):
                yield from keys(v, f"{at}{k}.")
            else:
                yield at + k
    first, *rest = langs
    want = set(keys(langs[first]))
    return [f"{lang}: {key}" for lang in rest for key in sorted(want - set(keys(langs[lang])))]


def say(page, words):
    """Write the main language into the markup, for readers and search engines that do not run scripts."""
    text = lambda key: html.escape(str(functools.reduce(lambda d, k: d[k], key.split("."), words)))
    page = re.sub(r'data-t-([a-z-]+)="([\w.-]+)"', lambda m: f'{m[0]} {m[1]}="{text(m[2])}"', page)
    return re.sub(r'(<[^>]*\bdata-t="([\w.-]+)"[^>]*>)', lambda m: m[1] + re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text(m[2])), page)


REF = re.compile(r"\[([^\]]+)\]\(([a-z]+)-([\w-]+)\)")


def marks(value, at, exists, long=20):
    """The marks of web/marks.js in every string of value: **strong** and *light* key words, [words](kind-id) links.
    exists(kind, id) says if a link leads somewhere. Returns what is wrong, one line each.
    At most one strong mark for every 20 words and one light for every 10; a text of `long` words or more has a strong one."""
    out = []
    if isinstance(value, dict):
        for k, v in value.items():
            out += marks(v, f"{at}.{k}", exists, long)
    elif isinstance(value, list):
        for i, v in enumerate(value):
            out += marks(v, f"{at}[{i}]", exists, long)
    elif isinstance(value, str):
        for _, kind, name in REF.findall(value):
            if not exists(kind, name):
                out.append(f"{at}: a link to {kind}-{name}, which does not exist")
        rest = REF.sub(r"\1", value)
        strong = re.findall(r"\*\*[^*]+\*\*", rest)
        light = re.findall(r"\*[^*]+\*", re.sub(r"\*\*[^*]+\*\*", "", rest))
        if re.sub(r"\*\*[^*]+\*\*|\*[^*]+\*", "", rest).count("*"):
            out.append(f"{at}: a * without its pair")
        words = len(re.sub(r"\*", "", rest).split())
        if len(strong) > max(1, words // 20):
            out.append(f"{at}: {len(strong)} strong marks in {words} words, keep at most {max(1, words // 20)}")
        if len(light) > max(1, words // 10):
            out.append(f"{at}: {len(light)} light marks in {words} words, keep at most {max(1, words // 10)}")
        if words >= long and not strong:
            out.append(f"{at}: {words} words and no **strong** key word")
    return out


def routine(site):
    """What D.section takes from a section's kb/site.toml: the routine of Routine Run and the reminders. Both optional."""
    return {"routine": site.get("routine") or None, "reminders": bool(site.get("reminders"))}


def worker(out, site):
    """The service worker of the reminders goes next to the page, so its scope is the section. Only when reminders are on."""
    if site.get("reminders"):
        (Path(out) / "sw.js").write_text((CORE / "web" / "sw.js").read_text(encoding="utf-8"), encoding="utf-8")


def glue(page, data, scripts, styles):
    """Fill the holes: the core's scripts, then the section's, the styles and the data. Every hole must be there once."""
    parts = {"/*{{core}}*/": "\n".join((CORE / "web" / f"{name}.js").read_text(encoding="utf-8") for name in SCRIPTS),
             "/*{{style}}*/": (CORE / "web" / "core.css").read_text(encoding="utf-8") + "\n" + "\n".join(Path(s).read_text(encoding="utf-8") for s in styles),
             "/*{{app}}*/": "\n".join(Path(s).read_text(encoding="utf-8") for s in scripts),
             "/*{{data}}*/null": json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")}
    for hole, text in parts.items():
        assert page.count(hole) == 1, hole
        page = page.replace(hole, text)
    return page


def head(site, langs, path=""):
    """Links to the same page in every language, for search engines."""
    first = langs[0]
    links = [f'<link rel="alternate" hreflang="{l}" href="{site}/{"" if l == first else l + "/"}{path}">' for l in langs]
    return "\n".join([*links, f'<link rel="alternate" hreflang="x-default" href="{site}/{path}">', f'<link rel="canonical" href="{site}/{path}">'])
