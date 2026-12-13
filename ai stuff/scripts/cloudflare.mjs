// Only the Node collector imports this module. Never include credentials in news.json.
export const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'

export async function generate(env, send, system, input, maxTokens, schema) {
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID) + '/ai/run/' + model
  const response = await send(endpoint, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer ' + env.CLOUDFLARE_API_TOKEN, 'Content-Type':'application/json'},
    body: JSON.stringify({
      messages: [{role:'system', content:system}, {role:'user', content:input}],
      temperature:0.1, max_tokens:maxTokens,
      response_format:schema ? {type:'json_schema', json_schema:schema} : undefined,
    }),
  })
  if (!response.ok) {
    const error = new Error('Cloudflare request failed')
    error.status = response.status
    throw error
  }
  const data = await response.json()
  if (!data.success) throw new Error('Cloudflare response unavailable')
  return data.result?.response
}
