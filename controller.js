import db from './db.js';
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

function parseDbBool(val) {
  return (
    val === true ||
    val === 1 ||
    (Buffer.isBuffer(val) && val[0] === 1)
  );
}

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

export function getRegister(req, res) {
  if (req.session.user) {
    return res.redirect(req.session.user.role === 'employee' ? '/emp_main' : '/');
  }

  res.render('register', {
    title: 'Create an account',
    error: null,
    form: {},
  });
}

export async function postRegister(req, res, next) {
  try {
    const username = (req.body.username || '').trim();
    const password = req.body.password || '';
    const confirmPassword = req.body.confirm_password || '';
    const firstName = (req.body.first_name || '').trim();
    const lastName = (req.body.last_name || '').trim();
    const email = (req.body.email || '').trim();
    const shippingAddress = (req.body.shipping_address || '').trim();

    if (!username || !password || !email) {
      return res.render('register', {
        title: 'Create an account',
        error: 'Username, email, and password are required.',
        form: req.body,
      });
    }

    if (password.length < 8) {
      return res.render('register', {
        title: 'Create an account',
        error: 'Password must be at least 8 characters.',
        form: req.body,
      });
    }

    if (password !== confirmPassword) {
      return res.render('register', {
        title: 'Create an account',
        error: 'The two passwords do not match.',
        form: req.body,
      });
    }

    const [existingUser] = await db.execute(
      'SELECT customer_id FROM Customer WHERE username = ?',
      [username]
    );
    if (existingUser.length > 0) {
      return res.render('register', {
        title: 'Create an account',
        error: 'That username is already taken.',
        form: req.body,
      });
    }

    const [existingEmail] = await db.execute(
      'SELECT customer_id FROM Customer WHERE email = ?',
      [email]
    );
    if (existingEmail.length > 0) {
      return res.render('register', {
        title: 'Create an account',
        error: 'That email address is already registered.',
        form: req.body,
      });
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    await db.execute(
      `INSERT INTO Customer (username, first_name, last_name, email, password, shipping_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username, firstName, lastName, email, hashedPassword, shippingAddress]
    );

    req.session.flash = {
      type: 'ok',
      text: 'Your account was created. Please log in.',
    };
    res.redirect('/login');
  } catch (error) {
    next(error);
  }
}

export function getLogin(req, res) {
  if (req.session.user) {
    return res.redirect(req.session.user.role === 'employee' ? '/emp_main' : '/');
  }

  const msg = res.locals.flash || null;

  res.render('login', {
    title: 'Customer login',
    msg,
  });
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

    const fullName = [customer.first_name, customer.last_name]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' ');

    req.session.user = {
      customer_id: customer.customer_id,
      username: customer.username,
      name: fullName || customer.first_name || customer.username,
      role: 'customer',
    };

    res.redirect('/');
  } catch (error) {
    next(error);
  }
}

export function getLogoutConfirm(req, res) {
  if (!req.session?.user) {
    return res.redirect('/login');
  }
  res.render('logout', { title: 'Log out' });
}

export function postLogout(req, res, next) {
  const wasEmployee = req.session?.user?.role === 'employee';
  req.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }

    res.clearCookie('connect.sid');
    res.cookie(
      'logout_flash',
      JSON.stringify({ type: 'ok', text: 'You have been logged out.' }),
      {
        maxAge: 60 * 1000,
        httpOnly: true,
        sameSite: 'lax',
      }
    );
    res.redirect(wasEmployee ? '/emp_login' : '/');
  });
}

function consumeLogoutFlash(req, res) {
  const rawCookie = req.headers?.cookie || '';
  const match = rawCookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('logout_flash='));

  if (!match) return null;

  res.clearCookie('logout_flash', { httpOnly: true, sameSite: 'lax' });

  try {
    return JSON.parse(decodeURIComponent(match.slice('logout_flash='.length)));
  } catch (_) {
    return null;
  }
}

export function getChangePassword(req, res) {
  if (!req.session?.user || req.session.user.role !== 'customer') {
    return res.redirect('/login');
  }

  res.render('change_password', {
    title: 'Change password',
    msg: null,
  });
}

export async function postChangePassword(req, res, next) {
  try {
    if (!req.session?.user || req.session.user.role !== 'customer') {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    const currentPassword = req.body.current_password || '';
    const newPassword = req.body.new_password || '';
    const confirmPassword = req.body.confirm_password || '';

    const [rows] = await db.execute(
      'SELECT password FROM Customer WHERE customer_id = ?',
      [customerId]
    );

    if (rows.length === 0) {
      return res.redirect('/login');
    }

    const isMatch = await bcrypt.compare(currentPassword, rows[0].password.trim());
    if (!isMatch) {
      return res.render('change_password', {
        title: 'Change password',
        msg: { type: 'error', text: 'Current password is incorrect.' },
      });
    }

    if (newPassword.length < 8) {
      return res.render('change_password', {
        title: 'Change password',
        msg: { type: 'error', text: 'New password must be at least 8 characters.' },
      });
    }

    if (newPassword !== confirmPassword) {
      return res.render('change_password', {
        title: 'Change password',
        msg: { type: 'error', text: 'The two new passwords do not match.' },
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await db.execute(
      'UPDATE Customer SET password = ? WHERE customer_id = ?',
      [hashedPassword, customerId]
    );

    req.session.flash = {
      type: 'ok',
      text: 'Your password has been updated.',
    };
    res.redirect('/');
  } catch (error) {
    next(error);
  }
}

// parameter route example
export function getParameter(req, res) {
  const parameter = req.params.id;

  console.log(`Your parameter id is: ${parameter}`);
  res.json({ message: 'Hello there!', parameter });
}

export async function getCategories(req, res, next) {
  try {
    if (req.session?.user?.role === 'employee') {
      return res.redirect('/emp_main');
    }

    const [categories] = await db.execute(
      'SELECT name, description FROM Category ORDER BY name'
    );

    const flash = res.locals.flash || consumeLogoutFlash(req, res) || null;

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
    if (req.session?.user?.role === 'employee') {
      return res.redirect('/emp_main');
    }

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
    if (!req.session?.user || req.session.user.role !== 'customer') {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    const productId = Number.parseInt(req.body.productId, 10);
    const quantity = Number.parseInt(req.body.quantity, 10);
    const category = (req.body.category || '').trim();
    const redirectUrl = category
      ? `/shop?category=${encodeURIComponent(category)}`
      : '/';

    if (!customerId) {
      req.session.flash = { type: 'error', text: 'Customer account not found in session.' };
      return res.redirect(redirectUrl);
    }

    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1) {
      req.session.flash = { type: 'error', text: 'Please enter a valid quantity.' };
      return res.redirect(redirectUrl);
    }

    // Verify the product exists and is not discontinued
    const [rows] = await db.execute(
      'SELECT product_id, name FROM Product WHERE product_id = ? AND discontinued = false',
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

    // Insert a new cart row or add to the existing quantity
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
    if (!req.session?.user || req.session.user.role !== 'customer') {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    const [rows] = await db.execute(
      `SELECT p.product_id,
              p.name,
              p.price,
              p.stock,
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
        stock: Number(row.stock),
        subtotal: price * quantity,
      };
    });

    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    const cartWarning = req.session.cartWarning || null;
    delete req.session.cartWarning;

    res.render('cart', {
      title: 'Your Shopping Cart',
      items,
      total,
      cartWarning,
    });
  } catch (error) {
    next(error);
  }
}

export async function postUpdateCart(req, res, next) {
  try {
    if (!req.session?.user || req.session.user.role !== 'customer') {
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

    const [result] = await db.execute(
      'UPDATE InShoppingCartOf SET quantity = ? WHERE customer_id = ? AND product_id = ?',
      [quantity, customerId, productId]
    );

    if (result.affectedRows === 0) {
      req.session.flash = { type: 'error', text: 'The item was not in your cart.' };
      return res.redirect('/cart');
    }

    req.session.flash = {
      type: 'ok',
      text: 'The quantity was updated.',
    };
    res.redirect('/cart');
  } catch (error) {
    next(error);
  }
}

export async function postRemoveFromCart(req, res, next) {
  try {
    if (!req.session?.user || req.session.user.role !== 'customer') {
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
      ? { type: 'ok', text: 'The item was removed from your cart.' }
      : { type: 'error', text: 'The item was not in your cart.' };

    res.redirect('/cart');
  } catch (error) {
    next(error);
  }
}

export async function postCheckout(req, res, next) {
  let conn;
  try {
    if (!req.session?.user || req.session.user.role !== 'customer') {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;
    if (!customerId) {
      req.session.flash = { type: 'error', text: 'Customer account not found in session.' };
      return res.redirect('/cart');
    }

    conn = await db.getConnection();

    // Ensure cart is not empty before calling checkout
    const [cartRows] = await conn.execute(
      'SELECT product_id FROM InShoppingCartOf WHERE customer_id = ? LIMIT 1',
      [customerId]
    );

    if (cartRows.length === 0) {
      req.session.flash = { type: 'error', text: 'Your cart is empty.' };
      return res.redirect('/cart');
    }

    await conn.execute('CALL checkout(?, @p_order_id, @p_out_of_stock_product)', [customerId]);
    const [[outVars]] = await conn.execute(
      'SELECT @p_order_id AS orderId, @p_out_of_stock_product AS badProductId'
    );

    const orderId = outVars?.orderId;
    const badProductId = outVars?.badProductId;

    if (badProductId != null) {
      const [prodRows] = await conn.execute(
        'SELECT name, stock, discontinued FROM Product WHERE product_id = ?',
        [badProductId]
      );
      const prod = prodRows[0];
      const stock = Number(prod?.stock ?? 0);
      const isDiscontinued = parseDbBool(prod?.discontinued);

      if (isDiscontinued) {
        req.session.cartWarning = {
          productId: Number(badProductId),
          text: 'discontinued',
        };
        req.session.flash = {
          type: 'error',
          text: `${prod?.name || 'An item'} is discontinued and unavailable. Please remove it from your cart before checking out.`,
        };
      } else {
        req.session.cartWarning = {
          productId: Number(badProductId),
          text: `only ${stock} left in stock`,
        };
        req.session.flash = {
          type: 'error',
          text: `Not enough stock for ${prod?.name || 'an item'}: only ${stock} left. Please update or remove this item. Nothing was charged and no order was created.`,
        };
      }

      return res.redirect('/cart');
    }

    if (!orderId) {
      req.session.flash = {
        type: 'error',
        text: 'Checkout could not be completed. Nothing was charged and no order was created.',
      };
      return res.redirect('/cart');
    }

    req.session.flash = {
      type: 'ok',
      text: `Thank you! Your order number is ${orderId}.`,
    };
    res.redirect('/orders');
  } catch (error) {
    next(error);
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

export async function getOrders(req, res, next) {
  try {
    if (!req.session?.user || req.session.user.role !== 'customer') {
      return res.redirect('/login');
    }

    const customerId = req.session.user.customer_id ?? req.session.user.id;

    // Fetch all orders for this customer (including cancelled), newest first
    const [orderRows] = await db.execute(
      `SELECT order_id, datetime, status, total
       FROM Orders
       WHERE customer_id = ?
       ORDER BY datetime DESC, order_id DESC`,
      [customerId]
    );

    if (orderRows.length === 0) {
      return res.render('orders', {
        title: 'My Orders',
        orders: [],
      });
    }

    // Fetch all line items for those orders in one query
    const orderIds = orderRows.map((o) => o.order_id);
    const placeholders = orderIds.map(() => '?').join(', ');

    const [itemRows] = await db.execute(
      `SELECT io.order_id,
              io.product_id,
              p.name AS product_name,
              io.price,
              io.quantity
       FROM InOrder io
       JOIN Product p ON io.product_id = p.product_id
       WHERE io.order_id IN (${placeholders})
       ORDER BY io.product_id`,
      orderIds
    );

    const itemsByOrder = new Map();
    for (const item of itemRows) {
      const price = Number(item.price);
      const quantity = Number(item.quantity);
      const enriched = {
        product_id: item.product_id,
        product_name: item.product_name,
        price: price,
        quantity,
        subtotal: price * quantity,
      };
      if (!itemsByOrder.has(item.order_id)) {
        itemsByOrder.set(item.order_id, []);
      }
      itemsByOrder.get(item.order_id).push(enriched);
    }

    const orders = orderRows.map((ord) => {
      const orderItems = itemsByOrder.get(ord.order_id) || [];
      const computedTotal = orderItems.reduce((sum, it) => sum + it.subtotal, 0);
      return {
        order_id: ord.order_id,
        datetime: ord.datetime,
        status: ord.status,
        total: ord.total != null ? Number(ord.total) : computedTotal,
        items: orderItems,
      };
    });

    res.render('orders', {
      title: 'My Orders',
      orders,
    });
  } catch (error) {
    next(error);
  }
}

export function getEmployeeLogin(req, res) {
  if (req.session.user?.role === 'employee') {
    return res.redirect(
      req.session.user.mustResetPassword ? '/emp_reset_password' : '/emp_main'
    );
  }
  if (req.session.user?.role === 'customer') {
    return res.redirect('/');
  }

  const msg = res.locals.flash || res.locals.flash || consumeLogoutFlash(req, res) || null;

  res.render('emp_login', {
    title: 'Employee login',
    msg,
  });
}

export async function postEmployeeLogin(req, res, next) {
  try {
    const username = (req.body.username || '').trim();
    const password = req.body.password || '';

    if (!username || !password) {
      return res.render('emp_login', {
        title: 'Employee login',
        msg: { type: 'error', text: 'Username and password are required.' },
      });
    }

    const [rows] = await db.execute(
      'SELECT employee_id, username, password, must_reset_password FROM Employee WHERE username = ?',
      [username]
    );

    if (rows.length === 0) {
      return res.render('emp_login', {
        title: 'Employee login',
        msg: { type: 'error', text: 'Invalid username.' },
      });
    }

    const employee = rows[0];
    const isMatch = await bcrypt.compare(password, employee.password.trim());

    if (!isMatch) {
      return res.render('emp_login', {
        title: 'Employee login',
        msg: { type: 'error', text: 'Invalid password.' },
      });
    }

    const mustResetPassword = parseDbBool(employee.must_reset_password);

    req.session.user = {
      employee_id: employee.employee_id,
      username: employee.username,
      role: 'employee',
      mustResetPassword,
    };

    if (mustResetPassword) {
      return res.redirect('/emp_reset_password');
    }

    res.redirect('/emp_main');
  } catch (error) {
    next(error);
  }
}

export function getEmployeeResetPassword(req, res) {
  if (!req.session?.user || req.session.user.role !== 'employee') {
    return res.redirect('/emp_login');
  }

  const msg = res.locals.flash || null;

  res.render('emp_reset_password', {
    title: 'Set your new password',
    msg,
  });
}

export async function postEmployeeResetPassword(req, res, next) {
  try {
    if (!req.session?.user || req.session.user.role !== 'employee') {
      return res.redirect('/emp_login');
    }

    const newPassword = req.body.new_password || '';
    const confirmPassword = req.body.confirm_password || '';

    if (newPassword.length < 8) {
      return res.render('emp_reset_password', {
        title: 'Set your new password',
        msg: { type: 'error', text: 'Password must be at least 8 characters.' },
      });
    }

    if (newPassword !== confirmPassword) {
      return res.render('emp_reset_password', {
        title: 'Set your new password',
        msg: { type: 'error', text: 'The two passwords do not match.' },
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await db.execute(
      'UPDATE Employee SET password = ?, must_reset_password = FALSE WHERE employee_id = ?',
      [hashedPassword, req.session.user.employee_id]
    );

    req.session.user.mustResetPassword = false;
    req.session.flash = {
      type: 'ok',
      text: 'Your password has been updated.',
    };
    res.redirect('/emp_main');
  } catch (error) {
    next(error);
  }
}

export async function getEmployeeMain(req, res, next) {
  try {
    if (!req.session?.user || req.session.user.role !== 'employee') {
      return res.redirect('/emp_login');
    }
    if (req.session.user.mustResetPassword) {
      return res.redirect('/emp_reset_password');
    }

    const selectedProductId = Number.parseInt(req.query.productId, 10);

    const [products] = await db.execute(
      `SELECT product_id,
              name,
              description,
              category,
              price,
              restock_threshold,
              stock,
              discontinued
       FROM Product
       ORDER BY product_id`
    );

    const formattedProducts = products.map((p) => {
      const isDiscontinued = parseDbBool(p.discontinued);
      const stock = Number(p.stock);
      const threshold = Number(p.restock_threshold ?? 0);
      return {
        ...p,
        price: Number(p.price),
        stock,
        restock_threshold: threshold,
        isDiscontinued,
        isLowStock: !isDiscontinued && stock <= threshold,
      };
    });

    const selectedProduct = Number.isInteger(selectedProductId)
      ? formattedProducts.find((p) => Number(p.product_id) === selectedProductId) || null
      : null;

    let stockHistory = [];
    let priceHistory = [];

    if (selectedProduct) {
      const [historyRows] = await db.execute(
        `SELECT ph.changed_at,
                ph.action,
                ph.old_price,
                ph.new_price,
                ph.old_stock,
                ph.new_stock,
                ph.order_id,
                ph.employee_id,
                e.username AS employee_username,
                o.customer_id,
                c.username AS customer_username
         FROM ProductHistory ph
         LEFT JOIN Employee e ON ph.employee_id = e.employee_id
         LEFT JOIN Orders o ON ph.order_id = o.order_id
         LEFT JOIN Customer c ON o.customer_id = c.customer_id
         WHERE ph.product_id = ?
         ORDER BY ph.changed_at ASC`,
        [selectedProduct.product_id]
      );

      stockHistory = historyRows
        .filter((h) => {
          const hasActor = Boolean(h.order_id || h.employee_id || h.employee_username);
          if (!hasActor) return false;

          if (h.action === 'INSERT') {
            return h.new_stock !== null && h.new_stock !== undefined;
          }

          const oldStock = h.old_stock !== null && h.old_stock !== undefined ? Number(h.old_stock) : null;
          const newStock = h.new_stock !== null && h.new_stock !== undefined ? Number(h.new_stock) : null;
          return oldStock !== null && newStock !== null && oldStock !== newStock;
        })
        .map((h) => {
          const oldStock = h.old_stock !== null && h.old_stock !== undefined ? Number(h.old_stock) : null;
          const newStock = h.new_stock !== null && h.new_stock !== undefined ? Number(h.new_stock) : null;
          const delta =
            oldStock !== null && newStock !== null
              ? newStock - oldStock
              : newStock !== null
                ? newStock
                : null;

          const byLabel = h.order_id
            ? `${h.customer_username || `customer #${h.customer_id ?? ''}`} (customer)`
            : `${h.employee_username || `employee #${h.employee_id}`} (employee)`;

          return {
            when: h.changed_at,
            action: h.action,
            oldStock,
            newStock,
            delta,
            by: byLabel,
            orderId: h.order_id,
          };
        });

      priceHistory = historyRows
        .filter((h) => {
          const hasActor = Boolean(h.employee_id || h.employee_username);
          if (!hasActor) return false;

          if (h.action === 'INSERT') {
            return h.new_price !== null && h.new_price !== undefined;
          }

          const oldPrice = h.old_price !== null && h.old_price !== undefined ? Number(h.old_price) : null;
          const newPrice = h.new_price !== null && h.new_price !== undefined ? Number(h.new_price) : null;
          return oldPrice !== null && newPrice !== null && oldPrice !== newPrice;
        })
        .map((h) => {
          const oldPrice = h.old_price !== null && h.old_price !== undefined ? Number(h.old_price) : null;
          const newPrice = Number(h.new_price);
          let pctChange = null;
          if (oldPrice !== null && oldPrice > 0) {
            pctChange = ((newPrice - oldPrice) / oldPrice) * 100;
          }

          return {
            when: h.changed_at,
            action: h.action,
            oldPrice,
            newPrice,
            pctChange,
            by: h.employee_username || `employee #${h.employee_id}`,
          };
        });
    }

    const msg = res.locals.flash || null;

    res.render('emp_main', {
      title: 'Employee Main Page',
      products: formattedProducts,
      selectedProduct,
      stockHistory,
      priceHistory,
      msg,
    });
  } catch (error) {
    next(error);
  }
}

export async function postEmployeePrice(req, res, next) {
  let conn;
  try {
    if (!req.session?.user || req.session.user.role !== 'employee') {
      return res.redirect('/emp_login');
    }
    if (req.session.user.mustResetPassword) {
      return res.redirect('/emp_reset_password');
    }

    const productId = Number.parseInt(req.body.productId, 10);
    const newPrice = Number.parseFloat(req.body.new_price);
    const redirectBack = Number.isInteger(productId)
      ? `/emp_main?productId=${productId}`
      : '/emp_main';

    if (!Number.isInteger(productId) || Number.isNaN(newPrice) || newPrice <= 0) {
      req.session.flash = { type: 'error', text: 'Please enter a valid positive price.' };
      return res.redirect(redirectBack);
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    await conn.execute('SET @employee_id = ?', [req.session.user.employee_id]);
    await conn.execute('SET @order_id = NULL');

    const [result] = await conn.execute(
      'UPDATE Product SET price = ? WHERE product_id = ?',
      [newPrice.toFixed(2), productId]
    );

    if (result.affectedRows === 0) {
      await conn.rollback();
      req.session.flash = { type: 'error', text: 'Product not found.' };
      return res.redirect('/emp_main');
    }

    await conn.commit();
    req.session.flash = { type: 'ok', text: 'Product price updated.' };
    res.redirect(`/emp_main?productId=${productId}`);
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    next(error);
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

export async function postEmployeeStock(req, res, next) {
  let conn;
  try {
    if (!req.session?.user || req.session.user.role !== 'employee') {
      return res.redirect('/emp_login');
    }
    if (req.session.user.mustResetPassword) {
      return res.redirect('/emp_reset_password');
    }

    const productId = Number.parseInt(req.body.productId, 10);
    const newStock = Number.parseInt(req.body.new_stock, 10);
    const redirectBack = Number.isInteger(productId)
      ? `/emp_main?productId=${productId}`
      : '/emp_main';

    if (!Number.isInteger(productId) || !Number.isInteger(newStock) || newStock < 0) {
      req.session.flash = { type: 'error', text: 'Please enter a valid non-negative stock quantity.' };
      return res.redirect(redirectBack);
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    await conn.execute('SET @employee_id = ?', [req.session.user.employee_id]);
    await conn.execute('SET @order_id = NULL');

    const [result] = await conn.execute(
      'UPDATE Product SET stock = ? WHERE product_id = ?',
      [newStock, productId]
    );

    if (result.affectedRows === 0) {
      await conn.rollback();
      req.session.flash = { type: 'error', text: 'Product not found.' };
      return res.redirect('/emp_main');
    }

    await conn.commit();
    req.session.flash = { type: 'ok', text: 'Product stock updated.' };
    res.redirect(`/emp_main?productId=${productId}`);
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    next(error);
  } finally {
    if (conn) {
      conn.release();
    }
  }
}
