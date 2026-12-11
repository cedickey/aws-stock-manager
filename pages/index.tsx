import Head from "next/head";
import {useEffect, useState} from "react";
import {ColumnsType} from "antd/es/table";
import {Button, Card, Col, Form, Input, InputNumber, message, Modal, Popconfirm, Row, Space, Statistic, Table, Tag, Typography} from "antd";
import { faker } from '@faker-js/faker';
import {Product} from ".prisma/client";

const LOW_STOCK = Number(process.env.NEXT_PUBLIC_LOW_STOCK_THRESHOLD ?? 5);

const layout = {
  labelCol: { span: 8 },
  wrapperCol: { span: 16 },
};

const tailLayout = {
  wrapperCol: { offset: 8, span: 16 },
};

const postJson = (url: string, body: any) => fetch(url, {
  method: 'POST',
  headers: {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(body)
});

type Health = {
  ec2: { running: boolean, instanceId: string | null, instanceType: string | null,
         availabilityZone: string | null, publicIp: string | null },
  database: { connected: boolean, engine: string, host: string, isRds: boolean,
              latencyMs?: number, productCount?: number },
  region: string | null,
  checkedAt: string,
};

// Shows which AWS resources are serving the app, using /api/health.
function AwsStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const refresh = () => fetch('/api/health').then(r => r.json()).then(setHealth).catch(() => setHealth(null));
  useEffect(() => { refresh(); }, []);

  const ok = (good: boolean, label: string) => <Tag color={good ? 'green' : 'red'}>{label}</Tag>;
  const {ec2, database} = health ?? {} as Partial<Health>;

  return <Card title="AWS deployment status" size="small" style={{ marginTop: 16 }}
               extra={<a onClick={refresh}>Refresh</a>}>
    {!health ? 'Checking…' : <Row gutter={16}>
      <Col xs={24} md={12}>
        <Typography.Text strong>Amazon EC2 (web/app server) </Typography.Text>
        {ok(!!ec2?.running, ec2?.running ? 'Running on EC2' : 'Not on EC2 (local)')}
        {ec2?.running && <ul style={{ margin: '8px 0' }}>
          <li>Instance: {ec2.instanceId} ({ec2.instanceType})</li>
          <li>Availability zone: {ec2.availabilityZone}</li>
          <li>Public IP: {ec2.publicIp ?? 'n/a'}</li>
        </ul>}
      </Col>
      <Col xs={24} md={12}>
        <Typography.Text strong>Amazon RDS (database) </Typography.Text>
        {ok(!!database?.connected, database?.connected ? 'Connected' : 'Unreachable')}
        {database?.isRds ? <Tag color="blue">RDS {database.engine}</Tag> : <Tag>{database?.engine}</Tag>}
        <ul style={{ margin: '8px 0' }}>
          <li>Endpoint: {database?.host}</li>
          {database?.connected && <li>Query round trip: {database.latencyMs} ms
            ({database.productCount} product rows)</li>}
        </ul>
      </Col>
      <Col span={24}><Typography.Text type="secondary">
        Region {health.region ?? 'n/a'} · checked {new Date(health.checkedAt).toLocaleTimeString()}
      </Typography.Text></Col>
    </Row>}
  </Card>;
}

export default function Home() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [form] = Form.useForm();

  useEffect(()=>{
    fetch('/api/all_products', {method: "GET"})
        .then(async res => {
          if (res.ok) setProducts(await res.json());
          else { setProducts([]); message.error('Could not load inventory from the database'); }
        })
        .catch(() => { setProducts([]); message.error('Could not reach the server'); });
  }, []);

  const onFinish = async (values: any) => {
    const url = editing ? '/api/update_product' : '/api/create_product';
    const body = editing ? {...values, id: editing.id} : values;
    postJson(url, body).then(async response => {
      if (response.status === 200) {
        const product: Product = await response.json();
        if (editing) {
          message.success('Updated ' + product.name);
          setProducts((products ?? []).map(p => p.id === product.id ? product : p));
        } else {
          message.success('Added ' + product.name);
          setProducts([...(products ?? []), product]);
        }
        setIsModalOpen(false);
      } else message.error(
          `Failed to save product (is the SKU unique?):\n ${JSON.stringify(await response.json())}`);
    }).catch(res=>{message.error(String(res))})
  };

  const onDelete = async (product: Product) => {
    postJson('/api/delete_product', {id: product.id}).then(async response => {
      if (response.status === 200) {
        message.success('Deleted ' + product.name);
        setProducts((products ?? []).filter(p => p.id !== product.id));
      } else message.error(`Failed to delete ${product.name}`);
    }).catch(res=>{message.error(String(res))})
  };

  const onAdjust = async (product: Product, delta: number) => {
    postJson('/api/adjust_stock', {id: product.id, delta}).then(async response => {
      const body = await response.json();
      if (response.status === 200) {
        const updated: Product = body;
        message.success(`${delta > 0 ? 'Received' : 'Shipped'} ${Math.abs(delta)} × ${updated.name} (now ${updated.quantity})`);
        setProducts(prev => (prev ?? []).map(p => p.id === updated.id ? updated : p));
      } else message.error(body?.error ?? `Failed to adjust ${product.name}`);
    }).catch(res=>{message.error(String(res))})
  };

  const showAddModal = () => {
    setEditing(null);
    form.resetFields();
    setIsModalOpen(true);
  };

  const showEditModal = (product: Product) => {
    setEditing(product);
    form.setFieldsValue(product);
    setIsModalOpen(true);
  };

  const handleCancel = () => {
    setIsModalOpen(false);
    form.resetFields();
  };

  const onReset = () => {
    form.resetFields();
  };

  const onFill = () => {
    form.setFieldsValue({
      sku: `SKU-${faker.string.alphanumeric({ length: 6, casing: 'upper' })}`,
      name: faker.commerce.productName(),
      category: faker.commerce.department(),
      quantity: faker.number.int({ min: 0, max: 100 }),
      price: Number(faker.commerce.price({ min: 1, max: 500 })),
      location: `Aisle ${faker.number.int({ min: 1, max: 20 })}, Shelf ${faker.string.alpha({ length: 1, casing: 'upper' })}`,
    });
  };

  const columns: ColumnsType<Product> = [
    {
      title: 'SKU',
      dataIndex: 'sku',
      key: 'sku',
      sorter: (a, b) => a.sku.localeCompare(b.sku),
    },
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: 'Category',
      dataIndex: 'category',
      key: 'category',
    },
    {
      title: 'Quantity',
      dataIndex: 'quantity',
      key: 'quantity',
      sorter: (a, b) => a.quantity - b.quantity,
      render: (qty: number) => qty === 0
          ? <Tag color="red">Out of stock</Tag>
          : qty <= LOW_STOCK ? <Tag color="orange">{qty} (low)</Tag> : qty,
    },
    {
      title: 'Adjust stock',
      key: 'adjust',
      render: (_, record) => (
          <Space size={4}>
            <Button size="small" disabled={record.quantity === 0} title="Ship 1"
                    onClick={()=>onAdjust(record, -1)}>−1</Button>
            <Button size="small" title="Receive 1" onClick={()=>onAdjust(record, 1)}>+1</Button>
            <Button size="small" title="Receive 10" onClick={()=>onAdjust(record, 10)}>+10</Button>
          </Space>
      ),
    },
    {
      title: 'Price',
      dataIndex: 'price',
      key: 'price',
      sorter: (a, b) => a.price - b.price,
      render: (price: number) => `$${price.toFixed(2)}`,
    },
    {
      title: 'Location',
      dataIndex: 'location',
      key: 'location',
    },
    {
      title: 'Last updated',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      render: (d: string) => new Date(d).toLocaleString(),
    },
    {
      title: 'Action',
      key: 'action',
      render: (_, record) => (
          <Space size="middle">
            <a onClick={()=>showEditModal(record)}>Edit</a>
            <Popconfirm title={`Delete ${record.name}?`} onConfirm={()=>onDelete(record)}>
              <a>Delete</a>
            </Popconfirm>
          </Space>
      ),
    },
  ];

  if (!products) return "Give me a second";

  const query = search.toLowerCase();
  const visible = products.filter(p =>
      [p.sku, p.name, p.category, p.location].some(v => v?.toLowerCase().includes(query)));
  const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);
  const totalValue = products.reduce((sum, p) => sum + p.quantity * p.price, 0);
  const lowCount = products.filter(p => p.quantity <= LOW_STOCK).length;

  return  <>
    <Head><title>Stock Manager</title></Head>
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <Typography.Title level={2}>Cloud Inventory Tracker</Typography.Title>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><Card><Statistic title="Products" value={products.length} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Units in stock" value={totalUnits} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Inventory value" value={totalValue} precision={2} prefix="$" /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Low / out of stock" value={lowCount}
          valueStyle={lowCount ? { color: '#cf1322' } : undefined} /></Card></Col>
      </Row>

      <Space style={{ marginBottom: 16 }}>
        <Button type="primary" onClick={showAddModal}>
          Add Product
        </Button>
        <Input.Search placeholder="Search SKU, name, category, location" allowClear
                      onChange={e => setSearch(e.target.value)} style={{ width: 320 }} />
      </Space>

      <Modal title={editing ? `Edit ${editing.name}` : 'Add Product'} onCancel={handleCancel}
             open={isModalOpen} footer={null} width={800}>
        <Form
            {...layout}
            form={form}
            name="product-form"
            onFinish={onFinish}
            style={{ maxWidth: 600 }}
        >
          <Form.Item name="sku" label="SKU" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="category" label="Category">
            <Input />
          </Form.Item>
          <Form.Item name="quantity" label="Quantity" rules={[{ required: true }]} initialValue={0}>
            <InputNumber min={0} precision={0} />
          </Form.Item>
          <Form.Item name="price" label="Unit price ($)" rules={[{ required: true }]} initialValue={0}>
            <InputNumber min={0} precision={2} step={0.01} />
          </Form.Item>
          <Form.Item name="location" label="Location">
            <Input />
          </Form.Item>

          <Form.Item {...tailLayout} >
            <Space>
              <Button type="primary" htmlType="submit">
                {editing ? 'Save' : 'Submit'}
              </Button>
              <Button htmlType="button" onClick={onReset}>
                Reset
              </Button>
              {!editing && <Button htmlType="button" onClick={onFill}>
                Fill form
              </Button>}
              <Button htmlType="button" onClick={handleCancel}>
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Table rowKey="id" columns={columns} dataSource={visible} />

      <AwsStatus />
    </div>
  </>;
}
