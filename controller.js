import bcrypt from 'bcrypt'; 
import db from './db.js';

// database connection example
export async function getDatabaseTest(req, res, next) {
	try {
		const [rows] = await db.execute(
			'SELECT * FROM university.users WHERE id = ?',
			[4]
		);

		console.log(rows);
		res.send(`Username: ${rows[0].username}`);
	} catch (error) {
		next(error);
	}
}

export function getLogin(req, res) {
	if (req.session.user) {
		return res.redirect(req.session.user.role === 'employee' ? '/employee' : '/');
	}
	const msg = req.session.flash || null;
	delete req.session.flash;
	res.render('login', { title: 'Customer login', msg });
}

export async function postLogin(req, res, next) {
	try {
		const username = (req.body.username || '').trim();
		const password = req.body.password || '';

		if (!username || !password) {
			return res.render('login', {
				title: 'Customer login',
				msg: { type: 'error', text: 'Username and password are required.' },
			});
		}

		const [rows] = await db.execute(
			'SELECT customer_id, username, first_name, last_name, password FROM Customer WHERE username = ?',
			[username]
		);

		if (rows.length === 0) {
			return res.render('login', {
				title: 'Customer login',
				msg: { type: 'error', text: 'Wrong username or password.' },
			});
		}

		const customer = rows[0];
		const isMatch = await bcrypt.compare(password, customer.password.trim());

		if (!isMatch) {
			return res.render('login', {
				title: 'Customer login',
				msg: { type: 'error', text: 'Wrong username or password.' },
			});
		}

		req.session.user = {
			customer_id: customer.customer_id,
			username: customer.username,
			fullName: `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.username,
			role: 'customer',
		};

		res.redirect('/');
	} catch (error) {
		next(error);
	}
}

export function getLogoutConfirm(req, res) {
	if (!req.session.user || req.session.user.role !== 'customer') {
		return res.redirect('/login');
	}
	res.render('logout', { title: 'Log out', cartCount: 0 });
}

export function postLogout(req, res, next) {
	req.session.destroy((error) => {
		if (error) {
			next(error);
			return;
		}

		res.clearCookie('connect.sid');
		res.redirect('/');
	});
}

// parameter route example
export function getParameter(req, res) {
	const parameter = req.params.id;

	console.log(`Your parameter id is: ${parameter}`);
	res.json({ message: 'Hello there!', parameter });
}

export async function getCategories(req, res, next) {
	try {
		const [categories] = await db.execute(
			'SELECT name, description FROM Category ORDER BY name'
		);

		res.render('cust_main', {
			title: 'Shop by Category',
			categories,
			products: [],
			selectedCategory: '',
		});
	} catch (error) {
		next(error);
	}
}

export async function getProductsByCategory(req, res, next) {
	try {
		const selectedCategory = (req.query.category || '').trim();

		const [categories] = await db.execute(
			'SELECT name, description FROM Category ORDER BY name'
		);

		if (!selectedCategory) {
			return res.render('cust_main', {
				title: 'Shop by Category',
				categories,
				products: [],
				selectedCategory: '',
			});
		}

		const [products] = await db.execute(
			`SELECT *
       FROM Product
       WHERE category = ? AND discontinued = false
       ORDER BY name`,
			[selectedCategory]
		);

		res.render('cust_main', {
			title: `Shop - ${selectedCategory}`,
			categories,
			products,
			selectedCategory,
		});
	} catch (error) {
		next(error);
	}
}

export async function postAddToCart(req, res, next) {
	try {
		if (!req.session?.user) {
			return res.redirect('/login');
		}

		const customerId = req.session.user.customer_id ?? req.session.user.id;
		const productId = Number.parseInt(req.body.productId, 10);
		const quantity = Number.parseInt(req.body.quantity, 10);
		const category = (req.body.category || '').trim();
		const redirectUrl = category
			? `/products?category=${encodeURIComponent(category)}`
			: '/';

		if (!customerId) {
			req.session.flash = { type: 'error', text: 'Customer account not found in session.' };
			return res.redirect(redirectUrl);
		}

		if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1) {
			req.session.flash = { type: 'error', text: 'Please enter a valid quantity.' };
			return res.redirect(redirectUrl);
		}

		const [rows] = await db.execute(
			'SELECT product_id, name, price, stock FROM Product WHERE product_id = ? AND discontinued = false',
			[productId]
		);

		if (rows.length === 0) {
			req.session.flash = {
				type: 'error',
				text: 'That product is no longer available.',
			};
			return res.redirect(redirectUrl);
		}

		const product = rows[0];

		await db.execute(
			`INSERT INTO InShoppingCartOf (customer_id, product_id, quantity)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
			[customerId, productId, quantity]
		);

		req.session.flash = {
			type: 'ok',
			text: `Added ${quantity} × ${product.name} to your cart.`,
		};

    res.redirect(redirectUrl);
  } catch (error) {
    next(error);
  }
}

export async function getCart(req, res, next) {
  try {
    if (!req.session?.user) {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    const [rows] = await db.execute(
      `SELECT p.product_id,
              p.name,
              p.price,
              c.quantity
       FROM InShoppingCartOf c
       JOIN Product p ON c.product_id = p.product_id
       WHERE c.customer_id = ?
       ORDER BY p.name`,
      [customerId]
    );

    const items = rows.map((row) => {
    const price = Number(row.price);
    const quantity = Number(row.quantity);
    return {
      ...row,
      price,
      quantity,
      subtotal: price * quantity,
    };
  });

  const total = items.reduce((sum, item) => sum + item.subtotal, 0);

  res.render('cart', {
    title: 'Your Shopping Cart',
    items,
    total,
  });
  } catch (error) {
    next(error);
  }
}

export async function postUpdateCart(req, res, next) {
  try {
    if (!req.session?.user) {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    const productId = Number.parseInt(req.body.productId, 10);
    const quantity = Number.parseInt(req.body.quantity, 10);

    if (!customerId) {
      req.session.flash = { type: 'error', text: 'Customer account not found in session.' };
      return res.redirect('/cart');
    }

    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 0) {
      req.session.flash = { type: 'error', text: 'Please enter a valid quantity.' };
      return res.redirect('/cart');
    }

    if (quantity === 0) {
      await db.execute(
        'DELETE FROM InShoppingCartOf WHERE customer_id = ? AND product_id = ?',
        [customerId, productId]
      );
      req.session.flash = { type: 'ok', text: 'Removed item from your cart.' };
      return res.redirect('/cart');
    }

    const [productRows] = await db.execute(
      'SELECT name, stock FROM Product WHERE product_id = ?',
      [productId]
    );

    if (productRows.length === 0) {
      req.session.flash = { type: 'error', text: 'Product not found.' };
      return res.redirect('/cart');
    }

    const product = productRows[0];
    if (quantity > Number(product.stock)) {
      req.session.flash = {
        type: 'error',
        text: `Only ${product.stock} of "${product.name}" available in stock.`,
      };
      return res.redirect('/cart');
    }

    const [result] = await db.execute(
      'UPDATE InShoppingCartOf SET quantity = ? WHERE customer_id = ? AND product_id = ?',
      [quantity, customerId, productId]
    );

    if (result.affectedRows === 0) {
      req.session.flash = { type: 'error', text: 'Item was not in your cart.' };
      return res.redirect('/cart');
    }

    req.session.flash = {
      type: 'ok',
      text: `Updated quantity for ${product.name} to ${quantity}.`,
    };
    res.redirect('/cart');
  } catch (error) {
    next(error);
  }
}

export async function postRemoveFromCart(req, res, next) {
  try {
    if (!req.session?.user) {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    const productId = Number.parseInt(req.body.productId, 10);

    if (!customerId) {
      req.session.flash = { type: 'error', text: 'Customer account not found in session.' };
      return res.redirect('/cart');
    }

    if (!Number.isInteger(productId)) {
      req.session.flash = { type: 'error', text: 'Invalid product.' };
      return res.redirect('/cart');
    }

    const [result] = await db.execute(
      'DELETE FROM InShoppingCartOf WHERE customer_id = ? AND product_id = ?',
      [customerId, productId]
    );

    req.session.flash = result.affectedRows > 0
      ? { type: 'ok', text: 'Removed item from your cart.' }
      : { type: 'error', text: 'Item was not in your cart.' };

    res.redirect('/cart');
  } catch (error) {
    next(error);
  }
}