// Работа с SQL.js (SQLite в браузере)
class NotesDatabase {
    constructor() {
        this.dbName = 'NotesApp';
        this.db = null;
        this.SQL = null;
    }

    async init() {
        try {
            // Загрузка SQL.js
            if (typeof initSqlJs === 'undefined') {
                throw new Error('SQL.js не загружен. Проверьте подключение скрипта.');
            }

            const SQL = await initSqlJs({
                locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
            });
            this.SQL = SQL;

            // Попытка загрузить существующую БД из localStorage
            const savedDb = localStorage.getItem(this.dbName);
            if (savedDb) {
                const uint8Array = new Uint8Array(JSON.parse(savedDb));
                this.db = new SQL.Database(uint8Array);
            } else {
                // Создание новой БД
                this.db = new SQL.Database();
                this.createTables();
            }
        } catch (error) {
            console.error('Ошибка инициализации SQL.js:', error);
            // Fallback: создание новой БД если не удалось загрузить
            if (!this.db && this.SQL) {
                this.db = new this.SQL.Database();
                this.createTables();
            } else {
                throw error;
            }
        }
    }

    // Создание таблиц
    createTables() {
        // Таблица пользователей
        this.db.run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                createdAt TEXT NOT NULL
            )
        `);

        // Таблица категорий
        this.db.run(`
            CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                userId INTEGER NOT NULL,
                name TEXT NOT NULL,
                createdAt TEXT NOT NULL,
                FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
            )
        `);

        // Таблица заметок
        this.db.run(`
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                userId INTEGER NOT NULL,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                categoryId INTEGER,
                createdAt TEXT NOT NULL,
                updatedAt TEXT NOT NULL,
                FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE SET NULL
            )
        `);

        // Индексы для ускорения поиска
        this.db.run('CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_categories_userId ON categories(userId)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_notes_userId ON notes(userId)');
        this.db.run('CREATE INDEX IF NOT EXISTS idx_notes_categoryId ON notes(categoryId)');

        this.saveDatabase();
    }

    // Сохранение базы данных в localStorage
    saveDatabase() {
        try {
            const data = this.db.export();
            const buffer = Array.from(data);
            localStorage.setItem(this.dbName, JSON.stringify(buffer));
        } catch (error) {
            console.error('Ошибка сохранения БД:', error);
        }
    }

    // Выполнение SQL запроса (для INSERT, UPDATE, DELETE)
    exec(sql, params = []) {
        try {
            if (params.length > 0) {
                const stmt = this.db.prepare(sql);
                stmt.bind(params);
                stmt.step();
                stmt.free();
            } else {
                this.db.run(sql);
            }
            this.saveDatabase();
        } catch (error) {
            console.error('SQL ошибка:', error);
            throw error;
        }
    }

    // Выполнение SQL запроса с возвратом всех строк
    execAll(sql, params = []) {
        try {
            if (params.length > 0) {
                // Подготовка запроса с параметрами
                const stmt = this.db.prepare(sql);
                stmt.bind(params);
                
                const results = [];
                while (stmt.step()) {
                    results.push(stmt.getAsObject());
                }
                stmt.free();
                
                if (results.length === 0) {
                    return { columns: [], values: [] };
                }
                
                // Преобразование в формат с columns и values
                const columns = Object.keys(results[0]);
                const values = results.map(row => columns.map(col => row[col]));
                return { columns, values };
            } else {
                const results = this.db.exec(sql);
                if (results.length === 0) {
                    return { columns: [], values: [] };
                }
                return {
                    columns: results[0].columns,
                    values: results[0].values
                };
            }
        } catch (error) {
            console.error('SQL ошибка:', error);
            throw error;
        }
    }

    // Работа с пользователями
    async registerUser(username, password) {
        // Проверка существования пользователя
        const checkResult = this.execAll('SELECT id FROM users WHERE username = ?', [username]);

        if (checkResult.values.length > 0) {
            throw new Error('Пользователь с таким именем уже существует');
        }

        // Создание нового пользователя
        this.exec(
            'INSERT INTO users (username, password, createdAt) VALUES (?, ?, ?)',
            [username, password, new Date().toISOString()]
        );

        const result = this.execAll('SELECT id FROM users WHERE username = ?', [username]);
        return result.values[0][0];
    }

    async loginUser(username, password) {
        const result = this.execAll(
            'SELECT id, username, password, createdAt FROM users WHERE username = ?',
            [username]
        );

        if (result.values.length === 0) {
            throw new Error('Неверное имя пользователя или пароль');
        }

        const userData = result.values[0];
        const user = {
            id: userData[0],
            username: userData[1],
            password: userData[2],
            createdAt: userData[3]
        };

        if (user.password !== password) {
            throw new Error('Неверное имя пользователя или пароль');
        }

        return user;
    }

    // Работа с категориями
    async getCategories(userId) {
        const result = this.execAll(
            'SELECT id, userId, name, createdAt FROM categories WHERE userId = ? ORDER BY name',
            [userId]
        );

        return result.values.map(row => ({
            id: row[0],
            userId: row[1],
            name: row[2],
            createdAt: row[3]
        }));
    }

    async addCategory(userId, name) {
        // Проверка существования категории
        const checkResult = this.execAll(
            'SELECT id FROM categories WHERE userId = ? AND LOWER(name) = LOWER(?)',
            [userId, name]
        );

        if (checkResult.values.length > 0) {
            throw new Error('Категория с таким именем уже существует');
        }

        this.exec(
            'INSERT INTO categories (userId, name, createdAt) VALUES (?, ?, ?)',
            [userId, name, new Date().toISOString()]
        );

        const result = this.execAll(
            'SELECT id FROM categories WHERE userId = ? AND name = ?',
            [userId, name]
        );

        return result.values[0][0];
    }

    async deleteCategory(categoryId) {
        // Удаление всех заметок этой категории
        this.exec('DELETE FROM notes WHERE categoryId = ?', [categoryId]);
        // Удаление категории
        this.exec('DELETE FROM categories WHERE id = ?', [categoryId]);
    }

    // Работа с заметками
    async getNotes(userId, categoryId = null) {
        let sql = `
            SELECT id, userId, title, content, categoryId, createdAt, updatedAt 
            FROM notes 
            WHERE userId = ?
        `;
        const params = [userId];

        if (categoryId !== null) {
            sql += ' AND categoryId = ?';
            params.push(categoryId);
        }

        sql += ' ORDER BY updatedAt DESC, createdAt DESC';

        const result = this.execAll(sql, params);

        return result.values.map(row => ({
            id: row[0],
            userId: row[1],
            title: row[2],
            content: row[3],
            categoryId: row[4],
            createdAt: row[5],
            updatedAt: row[6]
        }));
    }

    async addNote(userId, title, content, categoryId) {
        const now = new Date().toISOString();
        this.exec(
            'INSERT INTO notes (userId, title, content, categoryId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, title, content, categoryId, now, now]
        );

        const result = this.execAll(
            'SELECT id FROM notes WHERE userId = ? AND title = ? AND createdAt = ?',
            [userId, title, now]
        );

        return result.values[0][0];
    }

    async updateNote(noteId, title, content, categoryId) {
        const result = this.execAll('SELECT id FROM notes WHERE id = ?', [noteId]);

        if (result.values.length === 0) {
            throw new Error('Заметка не найдена');
        }

        this.exec(
            'UPDATE notes SET title = ?, content = ?, categoryId = ?, updatedAt = ? WHERE id = ?',
            [title, content, categoryId, new Date().toISOString(), noteId]
        );
    }

    async deleteNote(noteId) {
        this.exec('DELETE FROM notes WHERE id = ?', [noteId]);
    }

    async getNote(noteId) {
        const result = this.execAll(
            'SELECT id, userId, title, content, categoryId, createdAt, updatedAt FROM notes WHERE id = ?',
            [noteId]
        );

        if (result.values.length === 0) {
            return null;
        }

        const row = result.values[0];
        return {
            id: row[0],
            userId: row[1],
            title: row[2],
            content: row[3],
            categoryId: row[4],
            createdAt: row[5],
            updatedAt: row[6]
        };
    }

    // Получение данных для просмотра таблиц
    getTableData(tableName) {
        let sql;
        switch (tableName) {
            case 'users':
                sql = 'SELECT id, username, password, createdAt FROM users ORDER BY id';
                break;
            case 'categories':
                sql = `
                    SELECT c.id, c.userId, u.username, c.name, c.createdAt 
                    FROM categories c 
                    LEFT JOIN users u ON c.userId = u.id 
                    ORDER BY c.id
                `;
                break;
            case 'notes':
                sql = `
                    SELECT n.id, n.userId, u.username, n.title, n.content, 
                           n.categoryId, c.name as categoryName, n.createdAt, n.updatedAt 
                    FROM notes n 
                    LEFT JOIN users u ON n.userId = u.id 
                    LEFT JOIN categories c ON n.categoryId = c.id 
                    ORDER BY n.updatedAt DESC, n.createdAt DESC
                `;
                break;
            case 'all':
                // Комплексный запрос со всеми данными
                sql = `
                    SELECT 
                        'note' as type, n.id, n.userId, u.username, n.title as name, 
                        n.content, c.name as categoryName, n.createdAt, n.updatedAt, NULL as password
                    FROM notes n
                    LEFT JOIN users u ON n.userId = u.id
                    LEFT JOIN categories c ON n.categoryId = c.id
                    UNION ALL
                    SELECT 
                        'category' as type, c.id, c.userId, u.username, c.name as name,
                        NULL as content, NULL as categoryName, c.createdAt, NULL as updatedAt, NULL as password
                    FROM categories c
                    LEFT JOIN users u ON c.userId = u.id
                    UNION ALL
                    SELECT 
                        'user' as type, u.id, u.id as userId, u.username, u.username as name,
                        NULL as content, NULL as categoryName, u.createdAt, NULL as updatedAt, u.password
                    FROM users u
                    ORDER BY createdAt DESC
                `;
                break;
            default:
                throw new Error('Неизвестная таблица: ' + tableName);
        }

        return this.execAll(sql);
    }

    // Выполнение произвольного SQL запроса
    executeCustomQuery(sql) {
        return this.execAll(sql);
    }
}

// Глобальный экземпляр базы данных
const db = new NotesDatabase();
