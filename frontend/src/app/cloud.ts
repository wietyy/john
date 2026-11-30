const REQUEST_TIMEOUT_MS = 20 * 1000;
const CONTENT_TYPE_HEADER = "Content-Type";
const JSON_CONTENT_TYPE = "application/json";

function buildRequestOptions(body: string): RequestInit {
  const headers = {
    [CONTENT_TYPE_HEADER]: JSON_CONTENT_TYPE,
  };
  const requestOptions: RequestInit = {
    method: "POST",
    headers: headers,
    body: body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  };

  return requestOptions;
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const responseText = await response.text();
  const hasText = responseText.length > 0;

  if (!hasText) {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(responseText);
    const isObject = typeof parsed === "object";
    const isNotNull = parsed !== null;
    const isArray = Array.isArray(parsed);

    if (!isObject || !isNotNull || isArray) {
      return {};
    }

    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function postJson(
  endpoint: string,
  requestBody: Record<string, string>,
): Promise<Record<string, unknown>> {
  const body = JSON.stringify(requestBody);
  const requestOptions = buildRequestOptions(body);

  let response: Response;

  try {
    response = await fetch(endpoint, requestOptions);
  } catch {
    const message = "Could not reach the JOHN server. Check your connection and try again.";
    throw new Error(message);
  }

  const jsonResponse = await readJsonResponse(response);

  if (!response.ok) {
    const serverError = jsonResponse.error;
    const isServerErrorMessage = typeof serverError === "string";
    const fallbackMessage = `The JOHN server returned an error (${response.status}).`;
    const message = isServerErrorMessage ? serverError : fallbackMessage;
    throw new Error(message);
  }

  return jsonResponse;
}

export async function getCloud(password: string): Promise<string> {
  const endpoint = "/api/getCloudData";
  const requestBody = { password };
  const jsonResponse = await postJson(endpoint, requestBody);

  const responseData = jsonResponse.data;
  const isResponseString = typeof responseData === "string";
  const data = isResponseString ? responseData : "";

  return data;
}

export async function setCloud(password: string, data: string): Promise<string> {
  const endpoint = "/api/setCloudData";
  const requestBody = { password, data };
  const jsonResponse = await postJson(endpoint, requestBody);

  const responseResult = jsonResponse.result;
  const isResultString = typeof responseResult === "string";
  const result = isResultString ? responseResult : "error";

  return result;
}
