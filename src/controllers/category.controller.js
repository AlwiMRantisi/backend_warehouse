import prisma from '../utils/prisma.js';

function parseId(value) {
    const id = Number.parseInt(value, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function invalidId(res) {
    return res.status(400).json({ message: 'ID tidak valid' });
}

// GET /categories
export const getCategories = async (req, res) => {
    try {
        const categories = await prisma.category.findMany();
        res.json(categories);
    } catch (error) {
        console.error('Error in getCategories:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// GET /categories/:id
export const getCategoryById = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (id === null) return invalidId(res);

        const category = await prisma.category.findUnique({ where: { id } });

        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        res.json(category);
    } catch (error) {
        console.error('Error in getCategoryById:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /categories
export const createCategory = async (req, res) => {
    try {
        const { nama, deskripsi, safetyStock } = req.body;

        if (!nama || !deskripsi) {
            return res.status(400).json({ message: 'Nama and deskripsi are required' });
        }

        const newCategory = await prisma.category.create({
            data: {
                nama,
                deskripsi,
                safetyStock: safetyStock ?? 0
            }
        });

        res.status(201).json({
            message: 'Category created successfully',
            category: newCategory
        });
    } catch (error) {
        console.error('Error in createCategory:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// PUT /categories/:id
export const updateCategory = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (id === null) return invalidId(res);

        const { nama, deskripsi, safetyStock } = req.body;

        const category = await prisma.category.findUnique({ where: { id } });

        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        const updateData = {};
        if (nama !== undefined) updateData.nama = nama;
        if (deskripsi !== undefined) updateData.deskripsi = deskripsi;
        if (safetyStock !== undefined) updateData.safetyStock = safetyStock;

        const updatedCategory = await prisma.category.update({
            where: { id },
            data: updateData
        });

        res.json({
            message: 'Category updated successfully',
            category: updatedCategory
        });
    } catch (error) {
        console.error('Error in updateCategory:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// DELETE /categories/:id
export const deleteCategory = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (id === null) return invalidId(res);

        const category = await prisma.category.findUnique({ where: { id } });

        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        await prisma.category.delete({ where: { id } });

        res.json({ message: 'Category deleted successfully' });
    } catch (error) {
        console.error('Error in deleteCategory:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
