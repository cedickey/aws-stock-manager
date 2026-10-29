// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next'
import prisma from "@/model/db";
import { productData } from "@/model/product";


export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse
) {
    if (req.method !== 'POST') return res.status(405).end();
    try {
        const product = await prisma.product.update({
            where: { id: Number(req.body.id) },
            data: productData(req.body),
        });
        res.status(200).json(product);
    } catch (e) {
        res.status(400).json(e);
    }
}
