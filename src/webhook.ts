import type { LeadWebhookPayload, WebhookHandlerOptions } from "./types";

/**
 * Create an Express-compatible route handler to receive leads
 * dispatched by meta-leads-core to your CRM webhook URL.
 *
 * @example
 * ```typescript
 * import express from 'express';
 * import { createLeadWebhookHandler } from 'facebook-leads-sdk';
 *
 * const app = express();
 * app.use(express.json());
 *
 * app.post('/api/meta-leads', createLeadWebhookHandler({
 *   onLead: async (lead) => {
 *     // lead is fully typed!
 *     const name = lead.leadData.field_data.find(f => f.name === 'full_name')?.values[0];
 *     const email = lead.leadData.field_data.find(f => f.name === 'email')?.values[0];
 *     const phone = lead.leadData.field_data.find(f => f.name === 'phone_number')?.values[0];
 *
 *     await myDatabase.contacts.create({ name, email, phone, source: 'facebook' });
 *     console.log(`New lead from page "${lead.pageName}": ${name}`);
 *   },
 *   onError: (error, lead) => {
 *     console.error('Failed to process lead:', error, lead?.leadgenId);
 *   },
 * }));
 * ```
 */
export function createLeadWebhookHandler(options: WebhookHandlerOptions) {
    return async (req: any, res: any) => {
        const lead = req.body as LeadWebhookPayload;

        // Basic validation
        if (!lead || !lead.leadgenId || !lead.leadData) {
            res.status(400).json({
                error: "Invalid lead payload",
                received: false,
            });
            return;
        }

        try {
            await options.onLead(lead);
            res.status(200).json({ received: true });
        } catch (error) {
            const err =
                error instanceof Error ? error : new Error(String(error));

            if (options.onError) {
                options.onError(err, lead);
            }

            res.status(500).json({
                error: "Failed to process lead",
                received: false,
            });
        }
    };
}

/**
 * Utility to extract a specific field value from lead data.
 *
 * @example
 * ```typescript
 * import { extractField } from 'facebook-leads-sdk';
 *
 * const name = extractField(lead.leadData, 'full_name');
 * const email = extractField(lead.leadData, 'email');
 * const phone = extractField(lead.leadData, 'phone_number');
 * ```
 */
export function extractField(
    leadData: LeadWebhookPayload["leadData"],
    fieldName: string
): string | undefined {
    return leadData.field_data.find((f) => f.name === fieldName)?.values[0];
}

/**
 * Utility to extract all fields from lead data as a flat key-value object.
 *
 * @example
 * ```typescript
 * import { extractAllFields } from 'facebook-leads-sdk';
 *
 * const fields = extractAllFields(lead.leadData);
 * // { full_name: "João Silva", email: "joao@email.com", phone_number: "+5511999999999" }
 * ```
 */
export function extractAllFields(
    leadData: LeadWebhookPayload["leadData"]
): Record<string, string> {
    const fields: Record<string, string> = {};
    for (const field of leadData.field_data) {
        fields[field.name] = field.values[0] ?? "";
    }
    return fields;
}
