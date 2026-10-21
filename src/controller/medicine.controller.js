import { Medicine } from '../models/Medicine.model.js';
import { MedicineCategory } from '../models/MedicineCategory.model.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/response.util.js';
import { s3Service } from '../services/s3.service.js';

// Public API - Get all medicines (for users to browse)
const getAllMedicines = async (req, res) => {
  try {
    const { 
      search, 
      category, 
      page = 1, 
      limit = 20,
      sortBy = 'name',
      sortOrder = 'asc',
      minPrice,
      maxPrice,
      requiresPrescription
    } = req.query;

    const query = {
      isActive: true,
      stock: { $gt: 0 }, // Only show medicines in stock
    };

    // Search by name, generic name, brand, or manufacturer
    if (search) {
      const searchConditions = [
        { name: { $regex: search, $options: 'i' } },
        { genericName: { $regex: search, $options: 'i' } },
        { manufacturer: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } }
      ];
      
      // Only search String type categories for backward compatibility
      try {
        searchConditions.push({
          $and: [
            { category: { $type: 2 } }, // BSON type 2 = string
            { category: { $regex: search, $options: 'i' } }
          ]
        });
      } catch (err) {
        // If type check fails, skip category search
      }
      
      query.$or = searchConditions;
    }

    // Filter by category
    if (category) {
      // Try to find category by name in MedicineCategory collection
      try {
        const escapedCategory = category.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
        const categoryDoc = await MedicineCategory.findOne({
          name: { $regex: new RegExp(`^${escapedCategory}$`, 'i') },
          isActive: true,
        });
        
        if (categoryDoc) {
          // Match both ObjectId references and legacy String matches
          const sanitized = category.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\s*(&|and)\s*/gi, '\\s*(&|and)\\s*');
          query.$or = [
            { category: categoryDoc._id },
            {
              $and: [
                { category: { $type: 2 } }, // BSON type 2 = string
                { category: { $regex: new RegExp(`^${sanitized}$`, 'i') } }
              ]
            }
          ];
        } else {
          // Fallback: legacy String category filter for backward compatibility
          const sanitized = category.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\s*(&|and)\s*/gi, '\\s*(&|and)\\s*');
          query.$and = [
            { category: { $type: 2 } }, // BSON type 2 = string
            { category: { $regex: new RegExp(`^${sanitized}$`, 'i') } }
          ];
        }
      } catch (err) {
        // If category lookup fails, fallback to String regex
        const sanitized = category.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\s*(&|and)\s*/gi, '\\s*(&|and)\\s*');
        query.$and = [
          { category: { $type: 2 } }, // BSON type 2 = string
          { category: { $regex: new RegExp(`^${sanitized}$`, 'i') } }
        ];
      }
    }

    // Filter by price range
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    // Filter by prescription requirement
    if (requiresPrescription !== undefined) {
      query.requiresPrescription = requiresPrescription === 'true';
    }

    // Sorting
    const sortOptions = {};
    if (sortBy === 'price') {
      sortOptions.price = sortOrder === 'desc' ? -1 : 1;
    } else if (sortBy === 'discount') {
      sortOptions.discountPercentage = -1;
    } else if (sortBy === 'name') {
      sortOptions.name = sortOrder === 'desc' ? -1 : 1;
    } else {
      sortOptions.createdAt = -1; // Default: newest first
    }

    const skip = (Number(page) - 1) * Number(limit);

    // Fetch medicines without population first (to avoid cast errors)
    const [medicinesRaw, total] = await Promise.all([
      Medicine.find(query)
        .select('-__v')
        .skip(skip)
        .limit(Number(limit))
        .sort(sortOptions)
        .lean(),
      Medicine.countDocuments(query),
    ]);

    // Manually populate categories to handle mixed String/ObjectId types
    const categoryIds = medicinesRaw
      .filter(m => m.category && typeof m.category === 'object')
      .map(m => m.category);
    
    let categoryMap = {};
    if (categoryIds.length > 0) {
      const categories = await MedicineCategory.find({ _id: { $in: categoryIds } })
        .select('name icon isActive')
        .lean();
      categoryMap = categories.reduce((map, cat) => {
        map[cat._id.toString()] = cat;
        return map;
      }, {});
    }

    // Apply manual population
    const medicinesPopulated = medicinesRaw.map(med => {
      if (med.category && typeof med.category === 'object') {
        const categoryId = med.category.toString();
        med.category = categoryMap[categoryId] || null;
      }
      // If category is string (legacy), leave it as is
      return med;
    });

    // Filter out medicines whose category is inactive
    const medicines = medicinesPopulated.filter(m => {
      // If category is populated and exists, check if it's active
      if (m.category && typeof m.category === 'object' && m.category.isActive !== undefined) {
        return m.category.isActive !== false;
      }
      // If category is just a string (legacy), include it
      return true;
    });

    // Calculate discount percentage and clean URLs
    const medicinesWithDiscount = medicines.map((medicine) => {
      const basePrice = medicine.mrp || medicine.price || 0;
      const salePrice = medicine.sellingPrice || medicine.discountedPrice || basePrice;
      const discountPct = basePrice > salePrice && basePrice > 0
        ? Math.round(((basePrice - salePrice) / basePrice) * 100)
        : 0;

      const formattedMedicine = {
        ...medicine,
        brand: medicine.brand || medicine.manufacturer,
        packSize: medicine.packSize || medicine.packaging,
        mrp: basePrice,
        sellingPrice: salePrice,
        discountPercentage: discountPct,
        finalPrice: salePrice,
      };

      if (formattedMedicine.imageUrl) {
        formattedMedicine.imageUrl = s3Service.cleanS3Url(formattedMedicine.imageUrl);
      }
      
      if (formattedMedicine.images && formattedMedicine.images.length > 0) {
        formattedMedicine.images = formattedMedicine.images.map(url => s3Service.cleanS3Url(url));
      }

      return formattedMedicine;
    });

    res.json(
      paginatedResponse(
        'Medicines fetched successfully',
        medicinesWithDiscount,
        Number(page),
        Number(limit),
        total
      )
    );
  } catch (error) {
    console.error('Get medicines error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to fetch medicines'));
  }
};

// Public API - Get medicines by category ID with pagination
const getMedicinesByCategoryController = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    // Find category and verify it's active
    const category = await MedicineCategory.findOne({
      _id: categoryId,
      isActive: true,
    });

    if (!category) {
      return res.status(404).json(errorResponse('Category not found or inactive'));
    }

    const skip = (Number(page) - 1) * Number(limit);

    const query = {
      category: categoryId,
      isActive: true,
      stock: { $gt: 0 },
    };

    const [medicinesRaw, total] = await Promise.all([
      Medicine.find(query)
        .select('-__v')
        .skip(skip)
        .limit(Number(limit))
        .sort({ name: 1 })
        .lean(),
      Medicine.countDocuments(query),
    ]);

    // Manually populate category to avoid cast errors
    const categoryData = await MedicineCategory.findById(categoryId).select('name icon').lean();
    const medicines = medicinesRaw.map(med => ({
      ...med,
      category: categoryData
    }));

    res.json(
      paginatedResponse(
        'Medicines fetched successfully',
        medicines,
        Number(page),
        Number(limit),
        total
      )
    );
  } catch (error) {
    console.error('Get medicines by category error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to fetch medicines'));
  }
};

// Public API - Get medicine by ID with Frequently Bought Together & Related Medicines
const getMedicineById = async (req, res) => {
  try {
    const { id } = req.params;

    const medicine = await Medicine.findOne({
      _id: id,
      isActive: true,
    })
      .populate('frequentlyBoughtTogether', 'name genericName brand manufacturer mrp sellingPrice price discountedPrice imageUrl images packSize stock')
      .lean();

    if (!medicine) {
      return res.status(404).json(errorResponse('Medicine not found'));
    }

    const basePrice = medicine.mrp || medicine.price || 0;
    const salePrice = medicine.sellingPrice || medicine.discountedPrice || basePrice;
    const discountPct = basePrice > salePrice && basePrice > 0
      ? Math.round(((basePrice - salePrice) / basePrice) * 100)
      : 0;

    // Fetch related medicines in the same category
    const relatedMedicines = await Medicine.find({
      category: medicine.category,
      _id: { $ne: medicine._id },
      isActive: true,
    })
      .select('name genericName brand manufacturer mrp sellingPrice price discountedPrice imageUrl images packSize stock')
      .limit(6)
      .lean();

    const formattedMedicine = {
      ...medicine,
      brand: medicine.brand || medicine.manufacturer,
      packSize: medicine.packSize || medicine.packaging,
      mrp: basePrice,
      sellingPrice: salePrice,
      discountPercentage: discountPct,
      finalPrice: salePrice,
      frequentlyBoughtTogether: medicine.frequentlyBoughtTogether || [],
      relatedMedicines: relatedMedicines || [],
    };

    res.json(successResponse('Medicine details fetched', formattedMedicine));
  } catch (error) {
    console.error('Get medicine by ID error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to fetch medicine'));
  }
};

// Public API - Get all categories (checks dynamic MedicineCategory model + distinct fallback)
const getCategories = async (req, res) => {
  try {
    const dynamicCategories = await MedicineCategory.find({ isActive: true })
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    if (dynamicCategories.length > 0) {
      const categoriesWithCount = await Promise.all(
        dynamicCategories.map(async (cat) => {
          // Count medicines with ObjectId reference
          const countByObjectId = await Medicine.countDocuments({
            category: cat._id,
            isActive: true,
            stock: { $gt: 0 },
          });
          
          // Also count legacy String matches for backward compatibility
          // Use $and with $type check to ensure field is string before regex
          let countByString = 0;
          try {
            const escapedName = cat.name.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
            countByString = await Medicine.countDocuments({
              $and: [
                { category: { $type: 2 } }, // BSON type 2 = string
                { category: { $regex: new RegExp(`^${escapedName}$`, 'i') } },
                { isActive: true },
                { stock: { $gt: 0 } }
              ]
            });
          } catch (err) {
            // If string count fails, just use ObjectId count
            console.error('Legacy string category count error:', err.message);
          }
          
          const count = countByObjectId + countByString;
          
          return {
            _id: cat._id,
            name: cat.name,
            slug: cat.slug,
            icon: cat.icon,
            image: cat.image,
            description: cat.description,
            count,
          };
        })
      );
      return res.json(successResponse('Categories fetched', categoriesWithCount));
    }

    // Fallback: distinct query from Medicine collection for legacy String categories
    const categories = await Medicine.distinct('category', { 
      isActive: true,
      stock: { $gt: 0 }
    }).then(cats => cats.filter(c => typeof c === 'string'));

    const categoriesWithCount = await Promise.all(
      categories.map(async (category) => {
        const count = await Medicine.countDocuments({
          category,
          isActive: true,
          stock: { $gt: 0 },
        });
        return { name: category, count };
      })
    );

    res.json(successResponse('Categories fetched', categoriesWithCount));
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to fetch categories'));
  }
};

// Public API - Check medicine availability and stock
const checkAvailability = async (req, res) => {
  try {
    const { medicines } = req.body; // Array of { medicineId, quantity }

    if (!medicines || !Array.isArray(medicines)) {
      return res.status(400).json(errorResponse('Medicines array is required'));
    }

    const availability = await Promise.all(
      medicines.map(async (item) => {
        const medicine = await Medicine.findById(item.medicineId).lean();
        
        if (!medicine) {
          return {
            medicineId: item.medicineId,
            available: false,
            reason: 'Medicine not found',
          };
        }

        if (!medicine.isActive) {
          return {
            medicineId: item.medicineId,
            available: false,
            reason: 'Medicine is not active',
          };
        }

        if (medicine.stock < item.quantity) {
          return {
            medicineId: item.medicineId,
            available: false,
            reason: `Insufficient stock. Available: ${medicine.stock}`,
            availableStock: medicine.stock,
          };
        }

        return {
          medicineId: item.medicineId,
          available: true,
          name: medicine.name,
          price: medicine.discountedPrice || medicine.price,
          availableStock: medicine.stock,
        };
      })
    );

    const allAvailable = availability.every(item => item.available);

    res.json(
      successResponse('Availability checked', {
        allAvailable,
        medicines: availability,
      })
    );
  } catch (error) {
    console.error('Check availability error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to check availability'));
  }
};

// Admin/Pharmacist - Add medicine
const addMedicine = async (req, res) => {
  try {
    // Parse request body and remove any invalid fields
    const medicineData = {
      ...req.body,
      pharmacist: req.user.userId, // Optional - can be null for general medicines
    };

    // Remove imageUrl and images from request body if they exist as objects
    // These will be set from uploaded files
    if (typeof medicineData.imageUrl === 'object') {
      delete medicineData.imageUrl;
    }
    if (medicineData.images && typeof medicineData.images === 'object' && !Array.isArray(medicineData.images)) {
      delete medicineData.images;
    }
    
    // Parse numeric fields that might come as strings from form-data
    if (medicineData.price) medicineData.price = Number(medicineData.price);
    if (medicineData.discountedPrice) medicineData.discountedPrice = Number(medicineData.discountedPrice);
    if (medicineData.stock) medicineData.stock = Number(medicineData.stock);
    
    // Parse boolean fields
    if (medicineData.requiresPrescription !== undefined) {
      medicineData.requiresPrescription = medicineData.requiresPrescription === 'true' || medicineData.requiresPrescription === true;
    }
    if (medicineData.isActive !== undefined) {
      medicineData.isActive = medicineData.isActive === 'true' || medicineData.isActive === true;
    }

    // Handle image uploads
    if (req.files && req.files.length > 0) {
      try {
        const { s3Service } = await import('../services/s3.service.js');
        const imageUrls = await s3Service.uploadMultipleFiles(
          req.files, 
          'medicine-images', 
          req.user.userId
        );
        
        // Extract file URLs from upload results - handle multiple formats
        medicineData.images = imageUrls.map(img => {
          // Handle if img is already a string
          if (typeof img === 'string') return img;
          // Handle object with fileUrl property
          if (img && img.fileUrl) return img.fileUrl;
          // Handle object with url property
          if (img && img.url) return img.url;
          // Fallback
          return String(img);
        });
        
        // Set first image as main imageUrl for backward compatibility
        if (medicineData.images.length > 0) {
          medicineData.imageUrl = medicineData.images[0];
        }
      } catch (uploadError) {
        console.error('Image upload error:', uploadError);
        return res.status(500).json(errorResponse('Failed to upload medicine images: ' + uploadError.message));
      }
    }

    const medicine = await Medicine.create(medicineData);

    res.status(201).json(successResponse('Medicine added successfully', medicine));
  } catch (error) {
    console.error('Add medicine error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to add medicine'));
  }
};

// Admin/Pharmacist - Update medicine
const updateMedicine = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body };

    // Remove imageUrl and images from request body if they exist as objects
    // These will be set from uploaded files
    if (typeof updates.imageUrl === 'object') {
      delete updates.imageUrl;
    }
    if (updates.images && typeof updates.images === 'object' && !Array.isArray(updates.images)) {
      delete updates.images;
    }

    // Handle new image uploads
    if (req.files && req.files.length > 0) {
      try {
        const { s3Service } = await import('../services/s3.service.js');
        const newImages = await s3Service.uploadMultipleFiles(
          req.files, 
          'medicine-images', 
          req.user.userId
        );
        
        // Get existing medicine to preserve old images if needed
        const existingMedicine = await Medicine.findById(id);
        if (!existingMedicine) {
          return res.status(404).json(errorResponse('Medicine not found'));
        }
        
        // Extract URLs from upload results - handle multiple formats
        const newImageUrls = newImages.map(img => {
          if (typeof img === 'string') return img;
          if (img && img.fileUrl) return img.fileUrl;
          if (img && img.url) return img.url;
          return String(img);
        });
        
        // Merge with existing images or replace based on replaceImages flag
        const replaceImages = req.body.replaceImages === 'true';
        if (replaceImages) {
          updates.images = newImageUrls;
        } else {
          // Append new images to existing ones (max 5 total)
          const existingImages = existingMedicine.images || [];
          const allImages = [...existingImages, ...newImageUrls];
          updates.images = allImages.slice(0, 5); // Keep max 5 images
        }
        
        // Update main imageUrl to first image
        if (updates.images && updates.images.length > 0) {
          updates.imageUrl = updates.images[0];
        }
      } catch (uploadError) {
        console.error('Image upload error:', uploadError);
        return res.status(500).json(errorResponse('Failed to upload medicine images: ' + uploadError.message));
      }
    }

    const medicine = await Medicine.findByIdAndUpdate(
      id,
      updates,
      { new: true, runValidators: true }
    );

    if (!medicine) {
      return res.status(404).json(errorResponse('Medicine not found'));
    }

    res.json(successResponse('Medicine updated successfully', medicine));
  } catch (error) {
    console.error('Update medicine error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to update medicine'));
  }
};

// Admin/Pharmacist - Delete medicine
const deleteMedicine = async (req, res) => {
  try {
    const { id } = req.params;

    const medicine = await Medicine.findByIdAndUpdate(
      id,
      { isActive: false },
      { new: true }
    );

    if (!medicine) {
      return res.status(404).json(errorResponse('Medicine not found'));
    }

    res.json(successResponse('Medicine deleted successfully'));
  } catch (error) {
    console.error('Delete medicine error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to delete medicine'));
  }
};

// Admin/Pharmacist - Update stock
const updateStock = async (req, res) => {
  try {
    const { id } = req.params;
    const { stock, operation = 'set' } = req.body; // operation: 'set', 'add', 'subtract'

    const medicine = await Medicine.findById(id);

    if (!medicine) {
      return res.status(404).json(errorResponse('Medicine not found'));
    }

    if (operation === 'set') {
      medicine.stock = stock;
    } else if (operation === 'add') {
      medicine.stock += stock;
    } else if (operation === 'subtract') {
      medicine.stock = Math.max(0, medicine.stock - stock);
    }

    await medicine.save();

    res.json(successResponse('Stock updated successfully', medicine));
  } catch (error) {
    console.error('Update stock error:', error);
    res.status(500).json(errorResponse(error.message || 'Failed to update stock'));
  }
};

// Admin/Pharmacist - Category CRUD
const adminCreateMedicineCategory = async (req, res) => {
  try {
    const { name, description, image, displayOrder } = req.body;
    if (!name) {
      return res.status(400).json(errorResponse("Category name is required"));
    }

    const category = new MedicineCategory({
      name,
      description,
      image,
      displayOrder: displayOrder || 0,
    });

    await category.save();
    res.status(201).json(successResponse("Medicine category created successfully", category));
  } catch (error) {
    res.status(400).json(errorResponse(error.message));
  }
};

const adminUpdateMedicineCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const category = await MedicineCategory.findByIdAndUpdate(id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!category) {
      return res.status(404).json(errorResponse("Category not found"));
    }
    res.json(successResponse("Medicine category updated successfully", category));
  } catch (error) {
    res.status(400).json(errorResponse(error.message));
  }
};

const adminDeleteMedicineCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const category = await MedicineCategory.findByIdAndUpdate(
      id,
      { isActive: false },
      { new: true }
    );
    if (!category) {
      return res.status(404).json(errorResponse("Category not found"));
    }
    res.json(successResponse("Medicine category deactivated successfully"));
  } catch (error) {
    res.status(500).json(errorResponse(error.message));
  }
};

export {
  getAllMedicines,
  getMedicineById,
  getMedicinesByCategoryController,
  getCategories,
  checkAvailability,
  addMedicine,
  updateMedicine,
  deleteMedicine,
  updateStock,
  adminCreateMedicineCategory,
  adminUpdateMedicineCategory,
  adminDeleteMedicineCategory,
};
