# Cloud Inventory Tracker (aws-stock-manager)

A lightweight web portal for tracking product inventory, hosted on **Amazon EC2** with data
stored in **Amazon RDS for MySQL**. Built with Next.js, Prisma (ORM) and Ant Design, adapted from
the course demo project (https://github.com/UNOCourseDemo/Demo).

## Features

- Inventory table with sorting and search (SKU, name, category, location)
- Add, edit and delete products (full CRUD against the database)
- Low-stock / out-of-stock tags (threshold set by `NEXT_PUBLIC_LOW_STOCK_THRESHOLD`)
- Summary cards: product count, units in stock, total inventory value, low-stock count
- "Fill form" button that generates fake product data for testing and demos

## Architecture

```
Browser ──HTTP :3000──▶ EC2 (Next.js app + API routes, Prisma) ──MySQL :3306──▶ RDS (MySQL)
```

| Path | Purpose |
|------|---------|
| `pages/index.tsx` | Inventory UI (table, add/edit modal, summary) |
| `pages/api/all_products.ts` | `GET` list all products |
| `pages/api/create_product.ts` | `POST` create a product |
| `pages/api/update_product.ts` | `POST` update a product by `id` |
| `pages/api/delete_product.ts` | `POST` delete a product by `id` |
| `model/db.ts` | Shared Prisma client |
| `model/product.ts` | Whitelists editable fields from request bodies |
| `prisma/schema.prisma` | `Product` table definition |

## Run locally (SQLite, no AWS needed)

1. `npm install`
2. In `prisma/schema.prisma` set `provider = "sqlite"`.
3. Create `.env` containing `DATABASE_URL="file:./dev.db"`.
4. `npx prisma db push` to create the table.
5. `npm run dev` and open http://localhost:3000

Set the provider back to `"mysql"` before deploying.

## Deploy on AWS (EC2 + RDS MySQL)

### 1. Security groups
- **`stock-web-sg`** (for EC2): inbound SSH 22 from *My IP*, Custom TCP 3000 from `0.0.0.0/0`.
- **`stock-db-sg`** (for RDS): inbound MySQL/Aurora 3306 with source = **`stock-web-sg`**
  (only the web server can reach the database, not the internet).

### 2. RDS
- Engine MySQL, Free tier template, `db.t3.micro` / `db.t4g.micro`, 20 GB.
- Set master username/password, **Public access: No**, security group `stock-db-sg`.
- Under *Additional configuration* set **Initial database name** to `inventory`.
- Copy the endpoint once the instance shows *Available*.

### 3. EC2
- Amazon Linux 2023, `t2.micro` / `t3.micro`, security group `stock-web-sg`, same VPC as RDS.
- SSH in and install Node.js and git:
  ```bash
  sudo dnf install -y nodejs git
  ```

### 4. Deploy the app
```bash
git clone <your-repo-url> aws-stock-manager && cd aws-stock-manager
npm install
cp .env.example .env    # then edit DATABASE_URL with your RDS endpoint/password
npx prisma db push      # creates the Product table in RDS
npm run build
npm start               # serves on port 3000
```
Open `http://<EC2-public-IP>:3000`.

To keep it running after you log out:
```bash
sudo npm install -g pm2
pm2 start npm --name stock -- start
pm2 save && pm2 startup   # run the command it prints
```

### 5. Cost control
Stop the EC2 and RDS instances when not working on the project, and delete them (plus any
snapshots) after the final demo is graded.
