// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next'
import prisma from "@/model/db";


export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse
) {
    if (req.method !== 'POST') return res.status(405).end();
    try {
        await prisma.product.delete({
            where: { id: Number(req.body.id) },
        });
        res.status(200).json('success');
    } catch (e) {
        res.status(400).json(e);
    }
}
