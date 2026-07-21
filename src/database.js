const products = [
  { id: 1, name: 'Teclado Mecânico', category: 'Periféricos', price: 489.9, stock: 18, emoji: '⌨️' },
  { id: 2, name: 'Monitor Ultrawide', category: 'Monitores', price: 2199.0, stock: 7, emoji: '🖥️' },
  { id: 3, name: 'Headset Studio', category: 'Áudio', price: 699.9, stock: 24, emoji: '🎧' },
  { id: 4, name: 'Mouse Precision', category: 'Periféricos', price: 329.9, stock: 42, emoji: '🖱️' },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function findProduct(id) {
  // Simula uma consulta custosa ao banco de dados principal.
  await sleep(650);
  return products.find((product) => product.id === Number(id)) ?? null;
}

export async function updateProduct(id, changes) {
  await sleep(300);
  const product = products.find((item) => item.id === Number(id));
  if (!product) return null;
  if (typeof changes.price === 'number' && changes.price > 0) product.price = changes.price;
  if (Number.isInteger(changes.stock) && changes.stock >= 0) product.stock = changes.stock;
  return product;
}

export function listProducts() {
  return products;
}
