// The call as code. It reads the address and the key from the environment and never holds the key.
export const languages = ['curl', 'python', 'typescript'] as const;
export type Language = (typeof languages)[number];

const shell = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

export function codeOf(language: Language, origin: string, body: object): string {
  const path = '/huginn/v1/chat/completions';
  const json = JSON.stringify(body, null, 2);
  if (language === 'curl') {
    return `export ODIN_BASE_URL=${shell(origin)}
printf 'Key: '; read -rs ODIN_KEY; export ODIN_KEY

curl "$ODIN_BASE_URL${path}" \\
  -H "Authorization: Bearer $ODIN_KEY" \\
  -H 'Content-Type: application/json' \\
  -d ${shell(json)}`;
  }
  if (language === 'python') {
    return `import json, os, urllib.request

request = urllib.request.Request(
    os.environ["ODIN_BASE_URL"] + "${path}",
    data=json.dumps(${json.replaceAll('\n', '\n    ')}).encode(),
    headers={
        "Authorization": "Bearer " + os.environ["ODIN_KEY"],
        "Content-Type": "application/json",
    },
)
with urllib.request.urlopen(request) as answer:
    print(json.load(answer)["choices"][0]["message"]["content"])`;
  }
  return `const answer = await fetch(process.env.ODIN_BASE_URL + "${path}", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + process.env.ODIN_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${json.replaceAll('\n', '\n  ')}),
});
if (!answer.ok) throw new Error(await answer.text());
console.log((await answer.json()).choices[0].message.content);`;
}
