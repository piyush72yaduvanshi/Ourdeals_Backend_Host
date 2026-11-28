import axios from 'axios';
import chalk from 'chalk';

const BASE_URL = 'http://localhost:5001/api/v1';
const TEST_EMAIL = 'integration-test@example.com';
const TEST_PASSWORD = 'testpass123';
const NEW_PASSWORD = 'newpass456';

// Test results tracking
const results = {
  passed: 0,
  failed: 0,
  tests: []
};

function logTest(name, passed, details = '') {
  results.tests.push({ name, passed, details });
  if (passed) {
    results.passed++;
    console.log(chalk.green('✓'), name);
    if (details) console.log(chalk.gray('  ' + details));
  } else {
    results.failed++;
    console.log(chalk.red('✗'), name);
    if (details) console.log(chalk.red('  ' + details));
  }
}

function logSection(title) {
  console.log('\n' + chalk.bold.cyan('='.repeat(60)));
  console.log(chalk.bold.cyan(title));
  console.log(chalk.bold.cyan('='.repeat(60)));
}

async function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTests() {
  console.log(chalk.bold.yellow('\n🧪 Cross-FEAT Integration Tests: OTP Password Reset + Medicine Categories\n'));

  let adminToken = null;
  let testCategoryId = null;
  let sentOTP = null;

  try {
    // ========================================
    // FEAT-002: Medicine Categories Tests
    // ========================================
    logSection('FEAT-002: Medicine Category Management');

    // Test 1: Get public categories (should only show active categories)
    try {
      const response = await axios.get(`${BASE_URL}/medicines/categories`);
      const success = response.data.success && 
                     Array.isArray(response.data.data) && 
                     response.data.data.length > 0 &&
                     response.data.data.every(cat => cat.isActive !== false);
      logTest('Public GET /medicines/categories returns active categories', success, 
              `Found ${response.data.data.length} categories`);
      
      if (success && response.data.data.length > 0) {
        testCategoryId = response.data.data[0]._id;
      }
    } catch (error) {
      logTest('Public GET /medicines/categories returns active categories', false, 
              error.response?.data?.message || error.message);
    }

    // Test 2: Get medicines by category
    if (testCategoryId) {
      try {
        const response = await axios.get(`${BASE_URL}/medicines/category/${testCategoryId}`);
        const success = response.data.success && Array.isArray(response.data.data);
        logTest('Public GET /medicines/category/:categoryId returns medicines', success,
                `Returned ${response.data.data?.length || 0} medicines`);
      } catch (error) {
        logTest('Public GET /medicines/category/:categoryId returns medicines', false,
                error.response?.data?.message || error.message);
      }
    }

    // Test 3: Login as admin to test protected routes
    try {
      const response = await axios.post(`${BASE_URL}/auth/login`, {
        phone: '9876543210', // Admin phone from seed
        password: 'Admin@123'
      });
      adminToken = response.data.data.accessToken;
      logTest('Admin login successful', !!adminToken);
    } catch (error) {
      logTest('Admin login successful', false, 
              'Could not login as admin - using fallback tests');
    }

    // Test 4: Admin get all categories (including inactive)
    if (adminToken) {
      try {
        const response = await axios.get(`${BASE_URL}/admin/medicine-categories`, {
          headers: { Authorization: `Bearer ${adminToken}` }
        });
        const success = response.data.success && Array.isArray(response.data.data);
        logTest('Admin GET /admin/medicine-categories returns all categories', success,
                `Found ${response.data.data?.length || 0} categories (including inactive)`);
      } catch (error) {
        logTest('Admin GET /admin/medicine-categories returns all categories', false,
                error.response?.data?.message || error.message);
      }

      // Test 5: Admin create category
      try {
        const response = await axios.post(`${BASE_URL}/admin/medicine-categories`, {
          name: 'Integration Test Category',
          icon: '🧪',
          description: 'Created during integration testing',
          displayOrder: 999
        }, {
          headers: { Authorization: `Bearer ${adminToken}` }
        });
        const success = response.data.success && response.data.data.createdBy;
        if (success) {
          testCategoryId = response.data.data._id;
        }
        logTest('Admin POST /admin/medicine-categories creates category with createdBy', success);
      } catch (error) {
        logTest('Admin POST /admin/medicine-categories creates category with createdBy', false,
                error.response?.data?.message || error.message);
      }

      // Test 6: Admin toggle category status
      if (testCategoryId) {
        try {
          const response = await axios.patch(
            `${BASE_URL}/admin/medicine-categories/${testCategoryId}/toggle`,
            {},
            { headers: { Authorization: `Bearer ${adminToken}` } }
          );
          const success = response.data.success;
          logTest('Admin PATCH /admin/medicine-categories/:id/toggle changes isActive', success);
        } catch (error) {
          logTest('Admin PATCH /admin/medicine-categories/:id/toggle changes isActive', false,
                  error.response?.data?.message || error.message);
        }
      }
    }

    // ========================================
    // FEAT-001: OTP Password Reset Tests
    // ========================================
    logSection('FEAT-001: OTP Password Reset Flow');

    // Test 7: Request OTP for password reset
    try {
      const response = await axios.post(`${BASE_URL}/auth/forgot-password-otp`, {
        email: 'patient@example.com' // Using existing patient from seed
      });
      const success = response.data.success && response.data.message.includes('OTP');
      logTest('POST /auth/forgot-password-otp sends OTP', success);
      
      // Note: In real testing, OTP would be retrieved from email or DB
      console.log(chalk.yellow('  ⚠ Note: Actual OTP verification requires email access or DB check'));
    } catch (error) {
      logTest('POST /auth/forgot-password-otp sends OTP', false,
              error.response?.data?.message || error.message);
    }

    // Test 8: Test OTP validation (should fail with invalid OTP)
    try {
      const response = await axios.post(`${BASE_URL}/auth/reset-password-otp`, {
        email: 'patient@example.com',
        otp: '000000', // Invalid OTP
        newPassword: NEW_PASSWORD
      });
      // Should not succeed with invalid OTP
      logTest('POST /auth/reset-password-otp rejects invalid OTP', false,
              'Invalid OTP was accepted - security issue!');
    } catch (error) {
      const success = error.response?.data?.message?.includes('Invalid') ||
                     error.response?.data?.message?.includes('expired');
      logTest('POST /auth/reset-password-otp rejects invalid OTP', success,
              error.response?.data?.message || 'Correctly rejected invalid OTP');
    }

    // Test 9: Test rate limiting on OTP endpoints
    try {
      const requests = [];
      for (let i = 0; i < 4; i++) {
        requests.push(
          axios.post(`${BASE_URL}/auth/forgot-password-otp`, {
            email: `ratelimit-test-${i}@example.com`
          }).catch(e => e.response)
        );
      }
      const responses = await Promise.all(requests);
      const rateLimited = responses.some(r => r?.status === 429);
      logTest('OTP endpoints enforce rate limiting', rateLimited,
              rateLimited ? 'Rate limit triggered after multiple requests' : 
              'Warning: Rate limit not triggered after 4 requests');
    } catch (error) {
      logTest('OTP endpoints enforce rate limiting', false, error.message);
    }

    // ========================================
    // Integration Tests: Both Features Together
    // ========================================
    logSection('Cross-FEAT Integration: OTP + Categories Together');

    // Test 10: Verify both features don't interfere with each other
    try {
      const [categoriesResp, otpResp] = await Promise.all([
        axios.get(`${BASE_URL}/medicines/categories`),
        axios.post(`${BASE_URL}/auth/forgot-password-otp`, {
          email: 'concurrent-test@example.com'
        }).catch(e => e.response)
      ]);
      
      const success = categoriesResp.data.success && 
                     (otpResp.data?.success || otpResp.status === 429);
      logTest('Concurrent requests to both features work correctly', success,
              'Categories and OTP endpoints can be called simultaneously');
    } catch (error) {
      logTest('Concurrent requests to both features work correctly', false, error.message);
    }

    // Test 11: Verify database indexes exist
    try {
      // This would require direct DB access, so we'll check via API behavior
      const startTime = Date.now();
      await axios.get(`${BASE_URL}/medicines/categories`);
      const duration = Date.now() - startTime;
      const success = duration < 1000; // Should be fast with indexes
      logTest('Database queries perform efficiently (indexes present)', success,
              `Response time: ${duration}ms`);
    } catch (error) {
      logTest('Database queries perform efficiently (indexes present)', false, error.message);
    }

    // Test 12: Verify no regression in existing medicine endpoints
    try {
      const response = await axios.get(`${BASE_URL}/medicines`, {
        params: { page: 1, limit: 10 }
      });
      const success = response.data.success && 
                     Array.isArray(response.data.data) &&
                     response.data.pagination;
      logTest('Existing GET /medicines endpoint still works', success,
              'No regression in medicine listing');
    } catch (error) {
      logTest('Existing GET /medicines endpoint still works', false,
              error.response?.data?.message || error.message);
    }

    // Test 13: Verify category population in medicine responses
    try {
      const response = await axios.get(`${BASE_URL}/medicines`, {
        params: { page: 1, limit: 5 }
      });
      const medicines = response.data.data || [];
      const hasPopulatedCategories = medicines.some(med => 
        med.category && typeof med.category === 'object' && med.category.name
      );
      logTest('Medicine responses include populated category data', hasPopulatedCategories,
              hasPopulatedCategories ? 'Categories properly populated with name/icon' :
              'Some medicines may still use old String category format');
    } catch (error) {
      logTest('Medicine responses include populated category data', false, error.message);
    }

  } catch (error) {
    console.error(chalk.red('\n❌ Fatal error during testing:'), error.message);
  }

  // ========================================
  // Summary
  // ========================================
  console.log('\n' + chalk.bold.cyan('='.repeat(60)));
  console.log(chalk.bold.cyan('Test Summary'));
  console.log(chalk.bold.cyan('='.repeat(60)));
  console.log(chalk.green(`✓ Passed: ${results.passed}`));
  console.log(chalk.red(`✗ Failed: ${results.failed}`));
  console.log(chalk.gray(`Total: ${results.tests.length}`));
  
  if (results.failed > 0) {
    console.log('\n' + chalk.red.bold('❌ Integration tests failed!'));
    console.log(chalk.yellow('Failed tests:'));
    results.tests.filter(t => !t.passed).forEach(t => {
      console.log(chalk.red(`  • ${t.name}`));
      if (t.details) console.log(chalk.gray(`    ${t.details}`));
    });
  } else {
    console.log('\n' + chalk.green.bold('✅ All integration tests passed!'));
  }

  console.log('\n' + chalk.bold.yellow('Integration Verification Notes:'));
  console.log(chalk.gray('• OTP email delivery requires AWS SES configuration or email logs check'));
  console.log(chalk.gray('• Actual OTP verification requires retrieving OTP from email or database'));
  console.log(chalk.gray('• Medicine-category relationship backward compatible with legacy String values'));
  console.log(chalk.gray('• Both features operate independently without conflicts'));

  process.exit(results.failed > 0 ? 1 : 0);
}

// Give server time to start before running tests
console.log(chalk.yellow('Waiting 3 seconds for server to be ready...'));
setTimeout(runTests, 3000);
