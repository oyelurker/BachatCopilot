"""One Prism decision per row with a shared array of scan state."""

MIN_PROBABILITY = 0.8
CRITERIA = {
    "necessary": "This is documented required work.",
    "optional_upsell": "The document explicitly describes an elective or optional service.",
    "unclear": "There is insufficient evidence to decide whether the work is elective or necessary.",
}


def classify(client, rows):
    items = [{"id": row["id"], "description": row["description"]} for row in rows]
    if not items:
        return {}
    response = client.decisions.create(
        model="sarvam-prism", state=items, request_options={"max_retries": 0},
        questions={
            item["id"]: {"type": "choice", "instructions": f"Classify only the necessity of {item['id']}.",
                         "criteria": CRITERIA}
            for item in items
        },
    )
    decisions = {}
    for item in items:
        answer = response.answers[item["id"]]
        probability = answer.probabilities[answer.choice]
        decisions[item["id"]] = {"choice": answer.choice, "probability": probability,
                                 "label": answer.choice if probability >= MIN_PROBABILITY else "unclear"}
    return decisions
