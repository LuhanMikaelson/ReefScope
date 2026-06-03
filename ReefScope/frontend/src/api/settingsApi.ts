import client from "./client";

// Save a HuggingFace token
export async function saveHFToken(token: string): Promise<void> {
    await client.post("/settings/hf-token", { token });
}

// Get the masked HuggingFace token and check if it's set
export async function getHFToken(): Promise<{
    masked_token: string;
    is_set: boolean;
}> {
    const { data } = await client.get("/settings/hf-token");
    return data;
}

// Delete the saved HuggingFace token
export async function deleteHFToken(): Promise<void> {
    await client.delete("/settings/hf-token");
}

// Reveal the full plain-text HuggingFace token
export async function revealHFToken(): Promise<{ token: string }> {
    const { data } = await client.get("/settings/hf-token/reveal");
    return data;
}
