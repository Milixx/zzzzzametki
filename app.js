// Текущий пользователь
let currentUser = null;
let currentNoteId = null;

// Инициализация приложения
async function init() {
    try {
        await db.init();
        
        // Проверка сохраненной сессии
        const savedUser = localStorage.getItem('currentUser');
        if (savedUser) {
            currentUser = JSON.parse(savedUser);
            showAppScreen();
            loadCategories();
            loadNotes();
        } else {
            showAuthScreen();
        }

        // Переключение между вкладками авторизации
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.tab;
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(tab + 'Form').classList.add('active');
            });
        });
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        alert('Ошибка инициализации приложения: ' + error.message);
    }
}

// Показ экрана авторизации
function showAuthScreen() {
    document.getElementById('authScreen').classList.add('active');
    document.getElementById('appScreen').classList.remove('active');
    currentUser = null;
    localStorage.removeItem('currentUser');
}

// Показ основного экрана
function showAppScreen() {
    document.getElementById('authScreen').classList.remove('active');
    document.getElementById('appScreen').classList.add('active');
}

// Регистрация
async function register() {
    const username = document.getElementById('registerUsername').value.trim();
    const password = document.getElementById('registerPassword').value;
    const passwordConfirm = document.getElementById('registerPasswordConfirm').value;
    const errorElement = document.getElementById('registerError');

    errorElement.textContent = '';

    if (!username || !password) {
        errorElement.textContent = 'Заполните все поля';
        return;
    }

    if (password !== passwordConfirm) {
        errorElement.textContent = 'Пароли не совпадают';
        return;
    }

    if (password.length < 4) {
        errorElement.textContent = 'Пароль должен быть не менее 4 символов';
        return;
    }

    try {
        await db.registerUser(username, password);
        alert('Регистрация успешна! Теперь войдите в систему.');
        // Переключение на вкладку входа
        document.querySelector('[data-tab="login"]').click();
        document.getElementById('loginUsername').value = username;
        document.getElementById('registerForm').querySelectorAll('input').forEach(input => input.value = '');
    } catch (error) {
        errorElement.textContent = error.message;
    }
}

// Вход
async function login() {
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errorElement = document.getElementById('loginError');

    errorElement.textContent = '';

    if (!username || !password) {
        errorElement.textContent = 'Заполните все поля';
        return;
    }

    try {
        const user = await db.loginUser(username, password);
        currentUser = user;
        localStorage.setItem('currentUser', JSON.stringify(user));
        showAppScreen();
        loadCategories();
        loadNotes();
        // Очистка формы
        document.getElementById('loginUsername').value = '';
        document.getElementById('loginPassword').value = '';
    } catch (error) {
        errorElement.textContent = error.message;
    }
}

// Выход
function logout() {
    if (confirm('Вы уверены, что хотите выйти?')) {
        showAuthScreen();
    }
}

// Загрузка категорий
async function loadCategories() {
    if (!currentUser) return;

    try {
        const categories = await db.getCategories(currentUser.id);
        const categorySelect = document.getElementById('noteCategory');
        const categoryFilter = document.getElementById('categoryFilter');
        const categoriesList = document.getElementById('categoriesList');

        // Очистка и заполнение выпадающего списка в форме
        categorySelect.innerHTML = '<option value="">Выберите категорию</option>';
        categories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            categorySelect.appendChild(option);
        });

        // Очистка и заполнение фильтра
        categoryFilter.innerHTML = '<option value="all">Все заметки</option>';
        categories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            categoryFilter.appendChild(option);
        });

        // Очистка и заполнение списка категорий в модальном окне
        categoriesList.innerHTML = '';
        if (categories.length === 0) {
            categoriesList.innerHTML = '<p class="empty-state">Нет категорий</p>';
        } else {
            categories.forEach(category => {
                const categoryItem = document.createElement('div');
                categoryItem.className = 'category-item';
                categoryItem.innerHTML = `
                    <span class="category-item-name">${escapeHtml(category.name)}</span>
                    <button class="category-item-delete" onclick="deleteCategory(${category.id})">Удалить</button>
                `;
                categoriesList.appendChild(categoryItem);
            });
        }
    } catch (error) {
        console.error('Ошибка загрузки категорий:', error);
        alert('Ошибка загрузки категорий: ' + error.message);
    }
}

// Добавление категории
async function addCategory() {
    const nameInput = document.getElementById('newCategoryName');
    const name = nameInput.value.trim();

    if (!name) {
        alert('Введите название категории');
        return;
    }

    try {
        await db.addCategory(currentUser.id, name);
        nameInput.value = '';
        loadCategories();
    } catch (error) {
        alert('Ошибка: ' + error.message);
    }
}

// Удаление категории
async function deleteCategory(categoryId) {
    if (!confirm('Удалить категорию? Все заметки в этой категории также будут удалены.')) {
        return;
    }

    try {
        await db.deleteCategory(categoryId);
        loadCategories();
        loadNotes(); // Перезагрузка заметок, так как некоторые могли быть удалены
    } catch (error) {
        alert('Ошибка удаления категории: ' + error.message);
    }
}

// Показ модального окна категорий
function showCategories() {
    document.getElementById('categoriesModal').classList.add('active');
    loadCategories();
}

// Показ SQL таблицы
async function showSqlTable(tableName, button = null) {
    // Обновление активной вкладки
    if (button) {
        document.querySelectorAll('.sql-tab-btn').forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');
    } else {
        // Обновление активной вкладки по имени таблицы
        const tableMap = {
            'users': 'Пользователи',
            'categories': 'Категории',
            'notes': 'Заметки',
            'all': 'Все данные'
        };
        document.querySelectorAll('.sql-tab-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.textContent.trim() === tableMap[tableName]) {
                btn.classList.add('active');
            }
        });
    }

    const resultContainer = document.getElementById('sqlQueryResult');
    resultContainer.innerHTML = '<div class="sql-loading">Загрузка данных...</div>';

    try {
        const result = db.getTableData(tableName);
        
        if (result.values.length === 0) {
            resultContainer.innerHTML = '<div class="empty-state"><p>Нет данных</p></div>';
            return;
        }

        // Создание таблицы
        let html = '<div class="sql-table-wrapper"><table class="sql-table"><thead><tr>';
        
        // Заголовки
        result.columns.forEach(col => {
            html += `<th>${escapeHtml(col)}</th>`;
        });
        html += '</tr></thead><tbody>';

        // Данные
        result.values.forEach(row => {
            html += '<tr>';
            row.forEach(cell => {
                const cellValue = cell === null ? '<em>NULL</em>' : escapeHtml(String(cell));
                html += `<td>${cellValue}</td>`;
            });
            html += '</tr>';
        });

        html += '</tbody></table></div>';
        html += `<div class="sql-info">Всего записей: ${result.values.length}</div>`;
        
        resultContainer.innerHTML = html;
    } catch (error) {
        resultContainer.innerHTML = `<div class="sql-error">Ошибка: ${escapeHtml(error.message)}</div>`;
        console.error('Ошибка загрузки таблицы:', error);
    }
}

// Закрытие модального окна категорий
function closeCategoriesModal() {
    document.getElementById('categoriesModal').classList.remove('active');
}

// Загрузка заметок
async function loadNotes(categoryId = null) {
    if (!currentUser) return;

    try {
        const notes = await db.getNotes(currentUser.id, categoryId);
        const container = document.getElementById('notesContainer');

        container.innerHTML = '';

        if (notes.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">📝</div>
                    <p>Нет заметок. Создайте первую заметку!</p>
                </div>
            `;
            return;
        }

        // Загружаем категории один раз для всех заметок
        const categories = await db.getCategories(currentUser.id);
        
        // Создаем карточки для всех заметок
        const noteCards = await Promise.all(notes.map(note => createNoteCard(note, categories)));
        noteCards.forEach(noteCard => {
            container.appendChild(noteCard);
        });
    } catch (error) {
        console.error('Ошибка загрузки заметок:', error);
        alert('Ошибка загрузки заметок: ' + error.message);
    }
}

// Создание карточки заметки
async function createNoteCard(note, categoriesCache = null) {
    const card = document.createElement('div');
    card.className = 'note-card';

    // Получение названия категории
    let categoryName = 'Без категории';
    if (note.categoryId) {
        try {
            let categories = categoriesCache;
            if (!categories) {
                categories = await db.getCategories(currentUser.id);
            }
            const category = categories.find(c => c.id === note.categoryId);
            if (category) {
                categoryName = category.name;
            }
        } catch (error) {
            console.error('Ошибка получения категории:', error);
        }
    }

    const date = new Date(note.updatedAt || note.createdAt);
    const formattedDate = date.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });

    card.innerHTML = `
        <div class="note-card-header">
            <div>
                <div class="note-card-title">${escapeHtml(note.title)}</div>
                <span class="note-card-category">${escapeHtml(categoryName)}</span>
            </div>
        </div>
        <div class="note-card-content">${escapeHtml(note.content)}</div>
        <div class="note-card-date">${formattedDate}</div>
        <div class="note-card-actions">
            <button class="btn-edit" onclick="editNote(${note.id})">✏️ Редактировать</button>
            <button class="btn-delete" onclick="deleteNote(${note.id})">🗑️ Удалить</button>
        </div>
    `;

    return card;
}

// Фильтрация заметок по категории
function filterNotes() {
    const categoryFilter = document.getElementById('categoryFilter');
    const categoryId = categoryFilter.value === 'all' ? null : parseInt(categoryFilter.value);
    loadNotes(categoryId);
}

// Показ формы добавления заметки
function showAddNoteForm() {
    currentNoteId = null;
    document.getElementById('noteFormTitle').textContent = 'Новая заметка';
    document.getElementById('noteForm').reset();
    document.getElementById('noteFormModal').classList.add('active');
    loadCategories(); // Обновление списка категорий
}

// Редактирование заметки
async function editNote(noteId) {
    try {
        const note = await db.getNote(noteId);
        if (!note || note.userId !== currentUser.id) {
            alert('Заметка не найдена');
            return;
        }

        currentNoteId = noteId;
        document.getElementById('noteFormTitle').textContent = 'Редактировать заметку';
        document.getElementById('noteTitle').value = note.title;
        document.getElementById('noteContent').value = note.content;
        document.getElementById('noteCategory').value = note.categoryId || '';
        document.getElementById('noteFormModal').classList.add('active');
        loadCategories(); // Обновление списка категорий
    } catch (error) {
        alert('Ошибка загрузки заметки: ' + error.message);
    }
}

// Закрытие формы заметки
function closeNoteForm() {
    document.getElementById('noteFormModal').classList.remove('active');
    currentNoteId = null;
}

// Сохранение заметки
async function saveNote(event) {
    event.preventDefault();

    const title = document.getElementById('noteTitle').value.trim();
    const content = document.getElementById('noteContent').value.trim();
    const categoryId = parseInt(document.getElementById('noteCategory').value) || null;

    if (!title || !content) {
        alert('Заполните все поля');
        return;
    }

    try {
        if (currentNoteId) {
            // Обновление существующей заметки
            await db.updateNote(currentNoteId, title, content, categoryId);
        } else {
            // Создание новой заметки
            await db.addNote(currentUser.id, title, content, categoryId);
        }

        closeNoteForm();
        loadNotes();
        
        // Сброс фильтра, если была отфильтрована категория
        const categoryFilter = document.getElementById('categoryFilter');
        if (categoryFilter.value !== 'all') {
            categoryFilter.value = 'all';
            loadNotes();
        }
    } catch (error) {
        alert('Ошибка сохранения заметки: ' + error.message);
    }
}

// Удаление заметки
async function deleteNote(noteId) {
    if (!confirm('Удалить эту заметку?')) {
        return;
    }

    try {
        await db.deleteNote(noteId);
        loadNotes();
    } catch (error) {
        alert('Ошибка удаления заметки: ' + error.message);
    }
}

// Экранирование HTML для безопасности
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Закрытие модальных окон при клике вне их
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
    }
});

// Показ просмотра SQL таблиц
function showSqlView() {
    document.getElementById('sqlViewModal').classList.add('active');
    showSqlTable('users'); // Показываем таблицу пользователей по умолчанию
}

// Закрытие модального окна SQL
function closeSqlViewModal() {
    document.getElementById('sqlViewModal').classList.remove('active');
}

// Инициализация при загрузке страницы
window.addEventListener('DOMContentLoaded', init);

