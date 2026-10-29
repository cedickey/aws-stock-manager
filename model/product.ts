// Picks only the editable Product fields from a request body and coerces
// numeric fields, so clients can't set id/createdAt/updatedAt directly.
export function productData(body: any) {
    return {
        sku: String(body.sku).trim(),
        name: String(body.name).trim(),
        category: body.category || null,
        quantity: Number(body.quantity) || 0,
        price: Number(body.price) || 0,
        location: body.location || null,
    }
}
