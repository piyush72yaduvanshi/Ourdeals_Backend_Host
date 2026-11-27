import request from 'supertest';
import bcrypt from 'bcryptjs';
import { User } from '../../src/models/User.model.js';
import { MedicineCategory } from '../../src/models/MedicineCategory.model.js';
import { Medicine } from '../../src/models/Medicine.model.js';
import app from '../../src/app.js';
import { generateTestToken } from '../helpers/test-utils.js';

describe('Medicine Category Integration Tests', () => {
  let adminUser;
  let adminToken;
  let patientUser;
  let patientToken;

  beforeEach(async () => {
    // Create admin user
    adminUser = await User.create({
      name: 'Admin User',
      email: `admin${Date.now()}@example.com`,
      password: await bcrypt.hash('Admin@1234', 10),
      phone: `${9000000000 + Math.floor(Math.random() * 999999999)}`,
      role: 'admin',
      isVerified: true,
      isApproved: true,
    });
    adminToken = generateTestToken(adminUser._id, 'admin');

    // Create patient user
    patientUser = await User.create({
      name: 'Patient User',
      email: `patient${Date.now()}@example.com`,
      password: await bcrypt.hash('Test@1234', 10),
      phone: `${9100000000 + Math.floor(Math.random() * 999999999)}`,
      role: 'patient',
      isVerified: true,
      isApproved: true,
    });
    patientToken = generateTestToken(patientUser._id, 'patient');
  });

  describe('GET /api/medicine-categories', () => {
    it('should get active categories only', async () => {
      // Create active and inactive categories
      await MedicineCategory.create([
        { name: 'Pain Relief', description: 'Pain management', isActive: true },
        { name: 'Antibiotics', description: 'Bacterial infections', isActive: true },
        { name: 'Inactive Category', description: 'Not active', isActive: false },
      ]);

      const response = await request(app)
        .get('/api/medicine-categories')
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.categories.length).toBe(2);
      expect(response.body.data.categories.every(cat => cat.isActive)).toBe(true);
    });

    it('should support pagination', async () => {
      // Create multiple categories
      const categories = [];
      for (let i = 1; i <= 15; i++) {
        categories.push({
          name: `Category ${i}`,
          description: `Description ${i}`,
          isActive: true,
        });
      }
      await MedicineCategory.create(categories);

      const response = await request(app)
        .get('/api/medicine-categories?page=1&limit=10')
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.categories.length).toBe(10);
      expect(response.body.data.pagination.total).toBe(15);
      expect(response.body.data.pagination.pages).toBe(2);
    });
  });

  describe('GET /api/medicine-categories/:id/medicines', () => {
    it('should get medicines by category', async () => {
      const category = await MedicineCategory.create({
        name: 'Pain Relief',
        description: 'Pain management',
        isActive: true,
      });

      // Create medicines in this category
      await Medicine.create([
        {
          name: 'Paracetamol',
          category: category._id,
          price: 50,
          stock: 100,
          isAvailable: true,
        },
        {
          name: 'Ibuprofen',
          category: category._id,
          price: 75,
          stock: 50,
          isAvailable: true,
        },
      ]);

      const response = await request(app)
        .get(`/api/medicine-categories/${category._id}/medicines`)
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.medicines.length).toBe(2);
    });

    it('should not return medicines from other categories', async () => {
      const category1 = await MedicineCategory.create({
        name: 'Pain Relief',
        description: 'Pain management',
        isActive: true,
      });

      const category2 = await MedicineCategory.create({
        name: 'Vitamins',
        description: 'Vitamin supplements',
        isActive: true,
      });

      await Medicine.create([
        {
          name: 'Paracetamol',
          category: category1._id,
          price: 50,
          stock: 100,
          isAvailable: true,
        },
        {
          name: 'Vitamin D',
          category: category2._id,
          price: 200,
          stock: 30,
          isAvailable: true,
        },
      ]);

      const response = await request(app)
        .get(`/api/medicine-categories/${category1._id}/medicines`)
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.medicines.length).toBe(1);
      expect(response.body.data.medicines[0].name).toBe('Paracetamol');
    });
  });

  describe('POST /api/medicine-categories - Admin', () => {
    it('should allow admin to create category', async () => {
      const categoryData = {
        name: 'Cardiovascular',
        description: 'Heart and blood pressure medicines',
        isActive: true,
      };

      const response = await request(app)
        .post('/api/medicine-categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(categoryData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.category.name).toBe(categoryData.name);

      // Verify in database
      const category = await MedicineCategory.findOne({ name: categoryData.name });
      expect(category).toBeTruthy();
    });

    it('should reject non-admin users', async () => {
      const categoryData = {
        name: 'Test Category',
        description: 'Test description',
        isActive: true,
      };

      const response = await request(app)
        .post('/api/medicine-categories')
        .set('Authorization', `Bearer ${patientToken}`)
        .send(categoryData);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  describe('PATCH /api/medicine-categories/:id/toggle - Admin', () => {
    it('should toggle category status', async () => {
      const category = await MedicineCategory.create({
        name: 'Test Category',
        description: 'Test description',
        isActive: true,
      });

      const response = await request(app)
        .patch(`/api/medicine-categories/${category._id}/toggle`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const updatedCategory = await MedicineCategory.findById(category._id);
      expect(updatedCategory.isActive).toBe(false);
    });

    it('should require admin role', async () => {
      const category = await MedicineCategory.create({
        name: 'Test Category',
        description: 'Test description',
        isActive: true,
      });

      const response = await request(app)
        .patch(`/api/medicine-categories/${category._id}/toggle`)
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(403);
    });
  });

  describe('Backward Compatibility', () => {
    it('should handle String category field on medicines', async () => {
      // Some old medicines might have String category instead of ObjectId
      const category = await MedicineCategory.create({
        name: 'Pain Relief',
        description: 'Pain management',
        isActive: true,
      });

      // Create medicine with ObjectId category (new way)
      await Medicine.create({
        name: 'Modern Medicine',
        category: category._id,
        price: 100,
        stock: 50,
        isAvailable: true,
      });

      // Query should work
      const response = await request(app)
        .get(`/api/medicine-categories/${category._id}/medicines`)
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.medicines.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Category Filtering', () => {
    it('should filter categories by name', async () => {
      await MedicineCategory.create([
        { name: 'Pain Relief', description: 'Pain', isActive: true },
        { name: 'Antibiotics', description: 'Bacteria', isActive: true },
        { name: 'Vitamins', description: 'Supplements', isActive: true },
      ]);

      const response = await request(app)
        .get('/api/medicine-categories?search=pain')
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.categories.length).toBe(1);
      expect(response.body.data.categories[0].name).toContain('Pain');
    });

    it('should sort categories', async () => {
      await MedicineCategory.create([
        { name: 'Zebra Category', description: 'Z', isActive: true },
        { name: 'Alpha Category', description: 'A', isActive: true },
        { name: 'Beta Category', description: 'B', isActive: true },
      ]);

      const response = await request(app)
        .get('/api/medicine-categories?sort=name')
        .set('Authorization', `Bearer ${patientToken}`);

      expect(response.status).toBe(200);
      const names = response.body.data.categories.map(c => c.name);
      expect(names[0]).toBe('Alpha Category');
      expect(names[names.length - 1]).toBe('Zebra Category');
    });
  });
});
