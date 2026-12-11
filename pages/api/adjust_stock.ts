// Receive (+) or ship (-) stock for one product: POST { id, delta }.
// The change is a single atomic UPDATE in the database, so concurrent clicks
// never lose units, and stock can't go below zero.
import type { NextApiRequest, NextApiResponse } from 'next'
import prisma from "@/model/db";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
    const id = Number(req.body?.id)
    const delta = Number(req.body?.delta)
    if (!Number.isInteger(id) || !Number.isInteger(delta) || delta === 0)
        return res.status(400).json({ error: 'id and a non-zero integer delta are required' })
    try {
        const { count } = await prisma.product.updateMany({
            where: { id, quantity: { gte: Math.max(0, -delta) } },
            data: { quantity: { increment: delta } },
        })
        if (count === 0) {
            const exists = await prisma.product.findUnique({ where: { id } })
            return exists
                ? res.status(409).json({ error: `Only ${exists.quantity} in stock` })
                : res.status(404).json({ error: 'Product not found' })
        }
        return res.status(200).json(await prisma.product.findUnique({ where: { id } }))
    } catch (e) {
        return res.status(500).json(e)
    }
}
