"""Exercise the real relation build and packet writer on a tiny synthetic network."""
from pathlib import Path
from tempfile import TemporaryDirectory
import gzip, json, subprocess, sys

tools = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(tools))
from partition import partition


def route(i, style=None):
    tags = dict(type="route", route="subway", ref=str(i), colour="#fa941b")
    if style is not None:
        tags["ogap:badge"] = style
    return dict(type="relation", id=i, tags=tags, members=[
        dict(type="node", ref=1, role="stop"),
        dict(type="way", ref=100+i, role="", geometry=[
            dict(lon=142.1, lat=24.1), dict(lon=142.2, lat=24.2)])])


def master(i, style=""):
    return dict(type="relation", id=i+200,
                tags={"type":"route_master","route_master":"subway","ogap:badge":style},
                members=[dict(type="relation",ref=n) for n in (i, i+1)])


with TemporaryDirectory() as temp:
    root = Path(temp)
    out = root / "huaxia"
    out.mkdir()
    def write(name, elements):
        (root / (name+".json")).write_text(json.dumps(dict(elements=elements)))

    ring = [dict(lon=x, lat=y) for x,y in [(141,23),(143,23),(143,25),(141,25),(141,23)]]
    write("huaxia-boundary", [dict(id=28652, members=[dict(role="outer", geometry=ring)])])
    write("hx-sites", [dict(type="node", id=1, lon=142.1, lat=24.1,
                             tags=dict(railway="station", station="subway", name="Test"))])
    for name in ("station","members","train","bus","closed"):
        write("hx-"+name, [])
    write("hx-urban", [
        route(1), route(2,"invalid"), route(3," Circle_Outline "),
        route(4,"square"), route(5,"circle"), master(4,"square_outline"),
        route(6), route(7,"rounded_outline"), master(6),
        route(8,"square"), route(9,"circle"), master(8),
        route(10,"circle"), route(11,"circle"), master(10,"rounded"),
        route(12,"square"), route(13,"circle")])
    subprocess.run([sys.executable, str(tools / "hx-network.py")], cwd=temp, check=True)
    packets = partition(out)
    expected = {"1":None, "2":None, "3":"circle_outline", "4":"square_outline",
                "6":"rounded_outline", "8":None, "10":None, "12":"square", "13":"circle"}
    for key in ("r-284_48","s-284_48","overview","d-284_48"):
        _, styles = json.loads(gzip.decompress(packets["transit/"+key+".bin"]))
        if key.startswith("d"):
            actual = {s["ref"]:s.get("badge") for s in styles.values()}
        else:
            actual = {s[2]:s[3] if len(s)>3 else None for s in styles.values()}
            assert all(len(s)==(4 if expected[s[2]] else 3) for s in styles.values())
        assert actual == expected, (key, actual)
    print("Badge inheritance, conflict resolution and backwards compatibility passed.")
