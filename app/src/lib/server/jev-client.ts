import { JEV_API_KEY, JEV_BASE_URL, JEV_PATH } from '$app/env/private';
import { createJevClient } from './jev';

export const jev = createJevClient({
	apiKey: JEV_API_KEY,
	baseUrl: JEV_BASE_URL ?? 'https://api.typesafe.ai/v1',
	path: JEV_PATH
});
