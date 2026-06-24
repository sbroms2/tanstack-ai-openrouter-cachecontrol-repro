// Minimal, deterministic reproduction — no network / no API key.
// Shows that @tanstack/ai-openrouter drops a tool's `metadata.cacheControl`,
// so Anthropic prompt caching of tool definitions can never reach the wire.
//
//   npm install && node repro.mjs

import { convertToolsToProviderFormat } from '@tanstack/ai-openrouter'
import { ChatRequest$outboundSchema } from '@openrouter/sdk/models'

// A function tool carrying an Anthropic-style cache-control marker on metadata,
// exactly how @tanstack/ai-anthropic's customTool() sets it.
const tool = {
  name: 'shared_context',
  description: 'A large, identical instruction block we want cached as a leading tool.',
  inputSchema: { type: 'object', properties: {}, required: [] },
  metadata: { cacheControl: { type: 'ephemeral' } },
}

// 1) What the OpenRouter adapter's converter produces:
const [providerTool] = convertToolsToProviderFormat([tool])
console.log('1) converter output:        ', JSON.stringify(providerTool))
//    BUG: no cacheControl — the converter never reads tool.metadata.cacheControl.

// 2) What actually goes over the wire (run through the SDK's outbound serializer):
const wire = ChatRequest$outboundSchema.parse({
  model: 'anthropic/claude-sonnet-4.5',
  messages: [{ role: 'user', content: 'hi' }],
  tools: [providerTool],
})
console.log('2) serialized wire tool:    ', JSON.stringify(wire.tools[0]))
//    BUG: no cache_control on the wire -> prompt caching of the tool is impossible.

// 3) Proof the SDK already supports it: add `cacheControl` (camelCase) ourselves
//    and the serializer emits `cache_control`. So the converter is the only gap.
const wireFixed = ChatRequest$outboundSchema.parse({
  model: 'anthropic/claude-sonnet-4.5',
  messages: [{ role: 'user', content: 'hi' }],
  tools: [{ ...providerTool, cacheControl: { type: 'ephemeral' } }],
})
console.log('3) wire tool WITH forward:  ', JSON.stringify(wireFixed.tools[0]))
//    -> includes "cache_control":{"type":"ephemeral"}
