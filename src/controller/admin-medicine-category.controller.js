import { MedicineCategory } from '../models/MedicineCategory.model.js';
import { successResponse, errorResponse } from '../utils/response.util.js';
import { logger } from '../utils/logger.util.js';

// Get all categories (including inactive)
export const getAllCategories = async (req, res) => {
  try {
    const categories = await MedicineCategory.find()
      .populate('createdBy', 'firstName lastName email')
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    res.json(successResponse('Categories fetched successfully', categories));
  } catch (error) {
    logger.error('Get all categories error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to fetch categories'));
  }
};

// Create new category
export const createCategory = async (req, res) => {
  try {
    const { name, icon, description, displayOrder, isActive } = req.body;

    const categoryData = {
      name,
      icon: icon || '',
      description,
      displayOrder: displayOrder || 0,
      isActive: isActive !== undefined ? isActive : true,
      createdBy: req.user.userId,
    };

    const category = await MedicineCategory.create(categoryData);

    res.status(201).json(successResponse('Category created successfully', category));
  } catch (error) {
    logger.error('Create category error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to create category'));
  }
};

// Update category
export const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, icon, description, displayOrder, isActive } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (icon !== undefined) updates.icon = icon;
    if (description !== undefined) updates.description = description;
    if (displayOrder !== undefined) updates.displayOrder = displayOrder;
    if (isActive !== undefined) updates.isActive = isActive;

    const category = await MedicineCategory.findByIdAndUpdate(
      id,
      updates,
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json(errorResponse('Category not found'));
    }

    res.json(successResponse('Category updated successfully', category));
  } catch (error) {
    logger.error('Update category error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to update category'));
  }
};

// Toggle category status
export const toggleCategoryStatus = async (req, res) => {
  try {
    const { id } = req.params;

    const category = await MedicineCategory.findById(id);

    if (!category) {
      return res.status(404).json(errorResponse('Category not found'));
    }

    category.isActive = !category.isActive;
    await category.save();

    res.json(successResponse('Category status toggled successfully', category));
  } catch (error) {
    logger.error('Toggle category status error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to toggle category status'));
  }
};
