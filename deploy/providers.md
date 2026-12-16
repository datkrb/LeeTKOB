# Select a grading provider

Set `LLM_PROVIDER` in the worker's `.env`. Keep the keys on the VM. Run the same deployment
command after changes so Compose recreates the worker. Restarting a container keeps its old
environment. With `MODEL_OFF=1` neither backend is contacted.

## Gemini

```dotenv
LLM_PROVIDER=gemini
LLM_MODEL=gemini-3.5-flash-lite
LLM_API_KEY=
LLM_INPUT_USD_PER_1M=0.30
LLM_OUTPUT_USD_PER_1M=2.50
LLM_MAX_USD_PER_LAB=0.05
```

Fill in the key privately. These [standard reference rates](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite)
are used with reported token counts. Charges on a free plan may differ.

## OpenAI or a compatible gateway

```dotenv
LLM_PROVIDER=openai
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=
OPENAI_API_KEY=
OPENAI_RESPONSE_FORMAT=json_object
LLM_INPUT_USD_PER_1M=
LLM_OUTPUT_USD_PER_1M=
LLM_MAX_USD_PER_LAB=0.05
```

Supply the deployed model ID, its key and both USD rates per million tokens. Set both to
zero only for a free service. The worker checks the rates when a positive cap is configured.
`OPENAI_MODEL` takes precedence over the shared `LLM_MODEL`. A CLI `--model` overrides both.

Supply the prefix up to the API version. The client appends `/chat/completions` once.
Use a trusted HTTPS endpoint that accepts
[Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/)
and reports prompt and completion tokens. Loopback HTTP is available for local tests.
Use `OPENAI_RESPONSE_FORMAT=text` when a gateway cannot handle JSON mode.
The checker always validates JSON, constraint IDs and evidence lines. Model errors go to the
TA as `unsure`. Switching providers never retries a failed request against the other API.

Only the chosen client's key goes in its HTTP headers. Set unused keys to empty when possible.
Both clients share the [same checks](../docs/contract/model-providers.md) and the per-lab
budget. Each call starts only if recorded spend is below the limit. The last call may cross
that threshold. Set a provider-side spending limit as well.

## Private OpenAI-compatible endpoint on the same host

The worker can reach the Docker host through `host.docker.internal`. Use a trusted local
service listening on the Docker bridge, keep its port private and supply the API prefix
(including its version) in `OPENAI_BASE_URL`. Use HTTPS for external providers.

Supply non-secret overrides in `.env.host` and a dedicated `OPENAI_API_KEY` in
`.env.provider` with mode 600. To remove a previous Gemini key from the worker, set
`LLM_API_KEY=` in the override file. The deploy script loads `.env`, optional
`.env.host`, optional `.env.provider` and `.env.marking` in that order.
