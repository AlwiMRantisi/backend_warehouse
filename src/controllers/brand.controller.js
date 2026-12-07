import prisma from '../utils/prisma.js';

function parseId(value) {
    const id = Number.parseInt(value, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function invalidId(res) {
    return res.status(400).json({ message: 'ID tidak valid' });
}

// GET /brands
export const getBrands = async (req, res) => {
    try {
        const brands = await prisma.brand.findMany({
            include: {
                category: true
            }
        });
        res.json(brands);
    } catch (error) {
        console.error('Error in getBrands:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// GET /brands/:id
export const getBrandById = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (id === null) return invalidId(res);

        const brand = await prisma.brand.findUnique({
            where: { id },
            include: {
                category: true
            }
        });

        if (!brand) {
            return res.status(404).json({ message: 'Brand not found' });
        }

        res.json(brand);
    } catch (error) {
        console.error('Error in getBrandById:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// POST /brands
export const createBrand = async (req, res) => {
    try {
        const { nama, origin, identifier, categoryId } = req.body;

        if (!nama || !origin || !identifier || !categoryId) {
            return res.status(400).json({ message: 'Nama, origin, identifier, and categoryId are required' });
        }

        const parsedCategoryId = parseId(categoryId);
        if (parsedCategoryId === null) {
            return res.status(400).json({ message: 'categoryId tidak valid' });
        }

        // Check if category exists
        const category = await prisma.category.findUnique({
            where: { id: parsedCategoryId }
        });

        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        // Check if brand nama or identifier already exists
        const existingBrand = await prisma.brand.findFirst({
            where: {
                OR: [
                    { nama },
                    { identifier }
                ]
            }
        });

        if (existingBrand) {
            return res.status(400).json({ message: 'Brand name or identifier already exists' });
        }

        const newBrand = await prisma.brand.create({
            data: {
                nama,
                origin,
                identifier,
                categoryId: parsedCategoryId
            },
            include: {
                category: true
            }
        });

        res.status(201).json({
            message: 'Brand created successfully',
            brand: newBrand
        });
    } catch (error) {
        console.error('Error in createBrand:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// PUT /brands/:id
export const updateBrand = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (id === null) return invalidId(res);

        const { nama, origin, identifier, categoryId } = req.body;

        const brand = await prisma.brand.findUnique({ where: { id } });

        if (!brand) {
            return res.status(404).json({ message: 'Brand not found' });
        }

        let parsedCategoryId = null;
        if (categoryId !== undefined) {
            parsedCategoryId = parseId(categoryId);
            if (parsedCategoryId === null) {
                return res.status(400).json({ message: 'categoryId tidak valid' });
            }

            const category = await prisma.category.findUnique({
                where: { id: parsedCategoryId }
            });

            if (!category) {
                return res.status(404).json({ message: 'Category not found' });
            }
        }

        if (nama || identifier) {
            const existingBrand = await prisma.brand.findFirst({
                where: {
                    id: { not: id },
                    OR: [
                        ...(nama ? [{ nama }] : []),
                        ...(identifier ? [{ identifier }] : [])
                    ]
                }
            });

            if (existingBrand) {
                return res.status(400).json({ message: 'Brand name or identifier already exists' });
            }
        }

        const updateData = {};
        if (nama !== undefined) updateData.nama = nama;
        if (origin !== undefined) updateData.origin = origin;
        if (identifier !== undefined) updateData.identifier = identifier;
        if (parsedCategoryId !== null) updateData.categoryId = parsedCategoryId;

        const updatedBrand = await prisma.brand.update({
            where: { id },
            data: updateData,
            include: {
                category: true
            }
        });

        res.json({
            message: 'Brand updated successfully',
            brand: updatedBrand
        });
    } catch (error) {
        console.error('Error in updateBrand:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};

// DELETE /brands/:id
export const deleteBrand = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (id === null) return invalidId(res);

        const brand = await prisma.brand.findUnique({ where: { id } });

        if (!brand) {
            return res.status(404).json({ message: 'Brand not found' });
        }

        await prisma.brand.delete({ where: { id } });

        res.json({ message: 'Brand deleted successfully' });
    } catch (error) {
        console.error('Error in deleteBrand:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
