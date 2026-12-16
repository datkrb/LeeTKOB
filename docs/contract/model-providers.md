# Semantic model selection

## 1. Configuration

The worker and the dataset checker use one server-side provider per process, selected with
`LLM_PROVIDER=gemini` (default) or `LLM_PROVIDER=openai`. Neither a lab nor a submission can
set the destination. Unknown providers fail closed. `MODEL_OFF=1` skips semantic calls.
The worker must validate the selected configuration before processing a live queue.

Gemini uses `LLM_API_KEY` and `LLM_MODEL` as before. OpenAI-compatible endpoints use their own
`OPENAI_API_KEY`, `OPENAI_BASE_URL` (default `https://api.openai.com/v1`) and `OPENAI_MODEL`
(or `LLM_MODEL`). Never reuse the other provider's key on fallback. The base URL includes the
API version or gateway prefix. Use HTTPS except on loopback
or for the VM's own Docker host gateway (exact hostname `host.docker.internal`).
A host-local router must stay behind the VM firewall. The Docker host alias belongs only
to the worker. Reject embedded credentials,
queries, fragments and redirects. Configure `LLM_INPUT_USD_PER_1M` and `LLM_OUTPUT_USD_PER_1M`
for the chosen model. Both are required for a capped OpenAI worker, including explicit zero
rates for a free endpoint.

## 2. Wire format and fallback

Use [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/)
with Bearer authentication, separate system and user messages and explicit `stream: false`.
The checker expects one JSON completion including token usage. The user message contains the
same stripped prompt as Gemini. `OPENAI_RESPONSE_FORMAT=json_object` requests JSON by default.
Set `text` for a gateway that does not support `response_format`. Local validation is mandatory
in both modes. Do not retry with a different provider or send a second paid request on error.

Read the first assistant message, usage and genuine request ID (header, then response ID).
Reject refusals, incomplete completions and invalid output. Missing usage cannot be counted
as free success. On HTTP error, timeout or malformed data return `unsure` for manual review.
Never copy provider error bodies, credentials or submitted prompts into the operations trace.
The existing evidence checks, spending limit and TA review gate apply to both providers.
