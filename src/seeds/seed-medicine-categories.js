import mongoose from 'mongoose';
import { MedicineCategory } from '../models/MedicineCategory.model.js';
import dotenv from 'dotenv';

dotenv.config();

const categories = [
  {
    name: 'Tablets',
    icon: '💊',
    description: 'Solid medication in tablet form',
    displayOrder: 1,
    isActive: true,
  },
  {
    name: 'Syrups',
    icon: '🧴',
    description: 'Liquid medications and syrups',
    displayOrder: 2,
    isActive: true,
  },
  {
    name: 'Injections',
    icon: '💉',
    description: 'Injectable medications',
    displayOrder: 3,
    isActive: true,
  },
  {
    name: 'Ointments',
    icon: '🧴',
    description: 'Topical creams and ointments',
    displayOrder: 4,
    isActive: true,
  },
  {
    name: 'Drops',
    icon: '💧',
    description: 'Eye drops, ear drops, and nasal drops',
    displayOrder: 5,
    isActive: true,
  },
  {
    name: 'Supplements',
    icon: '🌿',
    description: 'Vitamins and nutritional supplements',
    displayOrder: 6,
    isActive: true,
  },
  {
    name: 'Baby Care',
    icon: '👶',
    description: 'Medicines and products for babies',
    displayOrder: 7,
    isActive: true,
  },
  {
    name: 'First Aid',
    icon: '🏥',
    description: 'First aid and emergency care products',
    displayOrder: 8,
    isActive: true,
  },
];

async function seedMedicineCategories() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/healthConnect');
    console.log('Connected to MongoDB');

    let seededCount = 0;

    for (const categoryData of categories) {
      const result = await MedicineCategory.findOneAndUpdate(
        { name: categoryData.name },
        { $set: categoryData },
        { upsert: true, new: true }
      );
      
      if (result) {
        seededCount++;
      }
    }

    console.log(`Seeded ${seededCount} categories`);

    // Disconnect from MongoDB
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  } catch (error) {
    console.error('Error seeding medicine categories:', error);
    process.exit(1);
  }
}

seedMedicineCategories();
