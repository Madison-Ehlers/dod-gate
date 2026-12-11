// Checks that JEV_API_KEY works, with one tiny live call to the decisions API.
// Run: npm run jev:check   (reads app/.env; never prints the key)

const apiKey = process.env.JEV_API_KEY;
const baseUrl = (process.env.JEV_BASE_URL || 'https://api.typesafe.ai/v1').replace(/\/+$/, '');
const path = (process.env.JEV_PATH || '/systemone').replace(/^\/*/, '/');
const model = process.env.JEV_MODEL || 'jev-1.14.0';

function fail(message) {
	console.error(`✗ ${message}`);
	process.exit(1);
}

if (!apiKey) {
	fail(
		'JEV_API_KEY is not set. Put it in app/.env (copy .env.example first). ' +
			'See "JEV key" in app/README.md.'
	);
}

console.log(`JEV_BASE_URL  ${baseUrl}`);
console.log(`JEV_PATH      ${path}`);
console.log(`JEV_MODEL     ${model}`);
console.log(`JEV_API_KEY   …${apiKey.slice(-4)} (${apiKey.length} chars)`);

const started = Date.now();
let res;
try {
	res = await fetch(`${baseUrl}${path}`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({
			model,
			state: {
				item: {
					title: 'Add Export CSV button',
					body: 'Acceptance criteria:\n- Button exports the table as CSV'
				}
			},
			questions: {
				has_acceptance_criteria: {
					type: 'noul',
					instructions: 'Does the item list explicit acceptance criteria?'
				}
			}
		}),
		signal: AbortSignal.timeout(30_000)
	});
} catch (e) {
	fail(`Could not reach ${baseUrl}: ${e instanceof Error ? e.message : e}`);
}

const text = await res.text();
if (res.status === 401 || res.status === 403) {
	fail(`${res.status}: the key was rejected. Check it was copied whole and matches JEV_BASE_URL.`);
}
if (res.status === 404) {
	fail(`404: ${baseUrl}${path} doesn't exist. Check JEV_BASE_URL and JEV_PATH.`);
}
if (!res.ok) fail(`${res.status}: ${text.slice(0, 300)}`);

let data;
try {
	data = JSON.parse(text);
} catch {
	fail(`Got ${res.status} but the body is not JSON: ${text.slice(0, 200)}`);
}
const answer = data?.answers?.has_acceptance_criteria;
if (!answer) fail(`Response has no answer for the test question: ${text.slice(0, 300)}`);

console.log(
	`✓ Key works. ${model} answered noul=${answer.noul} in ${Date.now() - started}ms ` +
		`(response model: ${data.model ?? 'unknown'}).`
);
