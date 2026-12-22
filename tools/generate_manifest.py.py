
# -*- coding: utf-8 -*-
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
OUTPUT = ROOT / "manifest.json"

UNIT_FOLDERS = [
    "1费", "2费", "3费", "4费", "5费", "7费"
]

ITEM_FOLDERS = [
    "普通装备",
    "光明装备",
    "神器",
    "纹章",
    "特殊装备",
    "专属装备"
]

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def scan(folder):
    result = []

    directory = ASSETS / folder

    if not directory.exists():
        return result

    for file in sorted(directory.iterdir()):
        if file.is_file() and file.suffix.lower() in IMAGE_EXTENSIONS:
            result.append({
                "id": file.stem,
                "name": file.stem,
                "image": f"assets/{folder}/{file.name}"
            })

    return result


def main():
    manifest = {
        "version": 1,
        "champions": {},
        "items": {}
    }

    for folder in UNIT_FOLDERS:
        manifest["champions"][folder] = scan(folder)

    for folder in ITEM_FOLDERS:
        manifest["items"][folder] = scan(folder)

    OUTPUT.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

    champion_count = sum(
        len(v) for v in manifest["champions"].values()
    )

    item_count = sum(
        len(v) for v in manifest["items"].values()
    )

    print("资源清单生成成功")
    print(f"棋子数量：{champion_count}")
    print(f"装备数量：{item_count}")
    print(f"文件位置：{OUTPUT}")


if __name__ == "__main__":
    main()
