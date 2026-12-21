#!/usr/bin/env python3
"""Check that Business native startup stays unbranded without changing its app icon."""

from pathlib import Path
from xml.etree import ElementTree as ET


APP = Path(__file__).resolve().parents[1]
ANDROID = APP / "android" / "app" / "src" / "main"
RES = ANDROID / "res"
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"


def root(path: Path) -> ET.Element:
    return ET.parse(path).getroot()


for folder in ("drawable", "drawable-v21"):
    layer = root(RES / folder / "launch_background.xml")
    assert layer.tag == "layer-list"
    assert len(layer) == 1 and layer[0].tag == "item" and not len(layer[0])
    assert layer[0].get(ANDROID_NS + "drawable") == "@color/launch_background"

for folder, family in (("values-v31", "Light"), ("values-night-v31", "Black")):
    theme = root(RES / folder / "styles.xml").find("style[@name='LaunchTheme']")
    assert theme is not None and family in theme.get("parent", "")
    items = {item.attrib["name"]: item.text for item in theme.findall("item")}
    assert items["android:windowBackground"] == "@drawable/launch_background"
    assert items["android:windowSplashScreenBackground"] == "@color/launch_background"
    assert items["android:windowSplashScreenAnimatedIcon"] == "@drawable/launch_icon_transparent"
    assert "android:windowSplashScreenBrandingImage" not in items

transparent = root(RES / "drawable" / "launch_icon_transparent.xml").find("solid")
assert transparent is not None
assert transparent.get(ANDROID_NS + "color") == "@android:color/transparent"

app = root(ANDROID / "AndroidManifest.xml").find("application")
assert app is not None and app.get(ANDROID_NS + "icon") == "@mipmap/ic_launcher"
activity = app.find("activity")
assert activity is not None and activity.get(ANDROID_NS + "theme") == "@style/LaunchTheme"
assert any(
    meta.get(ANDROID_NS + "name") == "io.flutter.embedding.android.NormalTheme"
    and meta.get(ANDROID_NS + "resource") == "@style/NormalTheme"
    for meta in activity.findall("meta-data")
)

launch = root(APP / "ios" / "Runner" / "Base.lproj" / "LaunchScreen.storyboard")
assert launch.get("launchScreen") == "YES"
assert launch.find(".//color[@key='backgroundColor']") is not None
assert launch.find(".//imageView") is None
assert launch.find(".//image") is None

print("Business Android and iOS launch resources are unbranded; launcher settings preserved.")
