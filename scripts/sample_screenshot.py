"""Draw the sample chat screenshot offered on the start page (public/samples/chat-screenshot.png).

A made-up client chat, not a real person: Hinglish with a phone number and an email, so judges and
new users can see screenshot reading and the covering of personal details without their own file.
Run: uv run --with pillow python scripts/sample_screenshot.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = "C:/Windows/Fonts/arial.ttf"
W, H = 900, 1180
OUT = Path(__file__).resolve().parent.parent / "public" / "samples" / "chat-screenshot.png"

# (from_client, lines, time)
MESSAGES = [
    (True, ["Hi! Meera here from Chai Kona cafe"], "10:02"),
    (True, ["I need a website for my cafe.", "Menu, photos and online table booking"], "10:03"),
    (False, ["Sure! How many pages and by when?"], "10:05"),
    (True, ["4 pages hona chahiye", "Need it before 20th January please"], "10:06"),
    (True, ["Budget around 30k", "Customers should pay by UPI"], "10:06"),
    (True, ["We will send the menu and photos.", "Logo hai already"], "10:07"),
    (True, ["Call me on 98765 43210", "or mail meera@example.com"], "10:08"),
]


def main() -> None:
    img = Image.new("RGB", (W, H), "#e5ddd5")
    d = ImageDraw.Draw(img)
    big = ImageFont.truetype(FONT, 32)
    small = ImageFont.truetype(FONT, 20)
    head = ImageFont.truetype(FONT, 34)

    d.rectangle([0, 0, W, 110], fill="#075e54")
    d.ellipse([28, 25, 88, 85], fill="#cfd8dc")
    d.text((110, 30), "Meera (Chai Kona)", font=head, fill="white")
    d.text((110, 70), "online", font=small, fill="#d0f0e8")

    y = 140
    for client, lines, time in MESSAGES:
        width = max(d.textlength(line, font=big) for line in lines) + 110
        height = 26 + 46 * len(lines) + 18
        x0 = 30 if client else W - 30 - width
        d.rounded_rectangle([x0, y, x0 + width, y + height], radius=16, fill="white" if client else "#dcf8c6")
        for i, line in enumerate(lines):
            d.text((x0 + 22, y + 18 + 46 * i), line, font=big, fill="#111111")
        d.text((x0 + width - 70, y + height - 30), time, font=small, fill="#667781")
        y += height + 22

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, optimize=True)
    print(OUT, img.size)


if __name__ == "__main__":
    main()
