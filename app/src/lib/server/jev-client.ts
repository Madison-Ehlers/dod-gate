import { JEV_API_KEY, JEV_BASE_URL } from '$app/env/private';
import { createJevClient } from './jev';

export const jev = createJevClient({
	apiKey: JEV_API_KEY,
	baseUrl: JEV_BASE_URL ?? 'https://api.typesafe.ai/v1'
});
