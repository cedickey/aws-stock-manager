// Reports which AWS resources are serving this request:
//  - EC2: instance identity read from the Instance Metadata Service (IMDSv2)
//  - RDS: a live round-trip query against the MySQL database
import type { NextApiRequest, NextApiResponse } from 'next'
import prisma from "@/model/db";

const IMDS = 'http://169.254.169.254/latest';

async function ec2Info() {
    try {
        const signal = AbortSignal.timeout(500);
        const token = await fetch(`${IMDS}/api/token`, {
            method: 'PUT', signal,
            headers: { 'X-aws-ec2-metadata-token-ttl-seconds': '60' },
        }).then(r => r.text());
        const get = (path: string) => fetch(`${IMDS}/meta-data/${path}`, {
            signal: AbortSignal.timeout(500),
            headers: { 'X-aws-ec2-metadata-token': token },
        }).then(r => r.ok ? r.text() : null);
        const [instanceId, instanceType, availabilityZone, publicIp] = await Promise.all([
            get('instance-id'), get('instance-type'), get('placement/availability-zone'), get('public-ipv4'),
        ]);
        return { running: true, instanceId, instanceType, availabilityZone, publicIp };
    } catch {
        // not on EC2 (e.g. local development)
        return { running: false, instanceId: null, instanceType: null, availabilityZone: null, publicIp: null };
    }
}

async function dbInfo() {
    const url = process.env.DATABASE_URL ?? '';
    let host = 'unknown';
    let engine = 'unknown';
    try {
        const parsed = new URL(url);
        engine = parsed.protocol.replace(':', '');
        host = parsed.hostname || 'local file';
    } catch { /* leave defaults */ }
    const started = Date.now();
    try {
        const productCount = await prisma.product.count();
        return {
            connected: true, engine, host,
            isRds: host.endsWith('.rds.amazonaws.com'),
            latencyMs: Date.now() - started, productCount,
        };
    } catch {
        return { connected: false, engine, host, isRds: host.endsWith('.rds.amazonaws.com') };
    }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const [ec2, database] = await Promise.all([ec2Info(), dbInfo()]);
    res.status(database.connected ? 200 : 503).json({
        ec2, database, region: process.env.AWS_REGION ?? ec2.availabilityZone?.slice(0, -1) ?? null,
        checkedAt: new Date().toISOString(),
    });
}
