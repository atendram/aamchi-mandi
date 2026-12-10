export async function api(path, input) {
  const options = input === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input)
  };
  const response = await fetch('./api/v1/' + path, options);
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}

export async function loadPilot(preview) {
  if (preview) return null;
  const response = await fetch('./api/v1/storefront');
  if (response.status === 404 || !response.headers.get('Content-Type')?.includes('application/json')) return null;
  if (!response.ok) throw new Error('The store is temporarily unavailable.');
  const data = await response.json();
  return Array.isArray(data.products) ? data : null;
}
