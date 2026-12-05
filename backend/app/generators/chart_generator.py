
from PIL import Image, ImageDraw
import random
import os


def generate_chart():

    categories = ["A", "B", "C", "D"]

    values = random.sample(range(20, 100), 4)

    width, height = 800, 500

    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)

    draw.text((300, 25), "Visual Task Factory - Bar Chart",
              fill="black")

    # Draw axes
    draw.line((100, 400, 720, 400), fill="black", width=3)
    draw.line((100, 80, 100, 400), fill="black", width=3)

    bar_width = 90
    gap = 50

    for i, value in enumerate(values):

        x = 140 + i * (bar_width + gap)
        bar_height = value * 3

        y = 400 - bar_height

        draw.rectangle(
            (x, y, x + bar_width, 400),
            fill="#4285F4"
        )

        draw.text(
            (x + 35, 410),
            categories[i],
            fill="black"
        )

        draw.text(
            (x + 30, y - 25),
            str(value),
            fill="black"
        )

    os.makedirs("static/generated", exist_ok=True)

    filename = f"chart_{random.randint(100000, 999999)}.png"

    image.save(f"static/generated/{filename}")

    # Independent ground truth
    tallest_index = values.index(max(values))

    ground_truth = {
        "values": dict(zip(categories, values)),
        "tallest_category": categories[tallest_index],
        "highest_value": max(values)
    }

    question = "Which category has the tallest bar?"



    return {
        "filename": filename,
        "question": question,
        "ground_truth": ground_truth
    }

if __name__ == "__main__":
    result = generate_chart()
    print(result)