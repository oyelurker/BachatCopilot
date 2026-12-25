import os
from pathlib import Path

from sarvamai import SarvamAI

env_file = Path(__file__).with_name(".env")
if env_file.is_file():
    for line in env_file.read_text(encoding="utf-8-sig").splitlines():
        name, separator, value = line.partition("=")
        if separator and name.strip() == "SARVAM_API_KEY":
            os.environ["SARVAM_API_KEY"] = value.strip()
            break

api_key = os.environ.get("SARVAM_API_KEY")
if not api_key:
    raise SystemExit("Paste your Sarvam API key into .env first.")

client = SarvamAI(api_subscription_key=api_key)
response = client.chat.completions_v2(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "What is the capital of India?"}],
    request_options={"max_retries": 0},
)
print(response.choices[0].message.content)
