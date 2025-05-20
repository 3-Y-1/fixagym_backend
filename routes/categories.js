const express = require('express');
const router = express.Router();
const Category = require('../models/Category');
const { s3 } = require('../config/s3');

// Get all categories
router.get('/', async (req, res) => {
  try {
    const categories = await Category.find();
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create a new category
router.post('/', async (req, res) => {
  try {
    const { name, description, color } = req.body;

    // Create category in MongoDB
    const category = new Category({
      name,
      description,
      color
    });

    // Create folder in S3
    await s3.putObject({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: `${name}/`,
      Body: ''
    }).promise();

    const savedCategory = await category.save();
    res.status(201).json(savedCategory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Update a category
router.put('/:id', async (req, res) => {
  try {
    const { name, description, color } = req.body;
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    // If name is being changed, update S3 folder
    if (name && name !== category.name) {
      // Create new folder
      await s3.putObject({
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: `${name}/`,
        Body: ''
      }).promise();

      // List all objects in old folder
      const oldObjects = await s3.listObjects({
        Bucket: process.env.AWS_BUCKET_NAME,
        Prefix: `${category.name}/`
      }).promise();

      // Copy objects to new folder and delete from old folder
      if (oldObjects.Contents) {
        for (const object of oldObjects.Contents) {
          const newKey = object.Key.replace(category.name, name);
          await s3.copyObject({
            Bucket: process.env.AWS_BUCKET_NAME,
            CopySource: `${process.env.AWS_BUCKET_NAME}/${object.Key}`,
            Key: newKey
          }).promise();
          await s3.deleteObject({
            Bucket: process.env.AWS_BUCKET_NAME,
            Key: object.Key
          }).promise();
        }
      }
    }

    const updatedCategory = await Category.findByIdAndUpdate(
      req.params.id,
      { name, description, color },
      { new: true }
    );

    res.json(updatedCategory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete a category
router.delete('/:id', async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    // Delete all objects in S3 folder
    const objects = await s3.listObjects({
      Bucket: process.env.AWS_BUCKET_NAME,
      Prefix: `${category.name}/`
    }).promise();

    if (objects.Contents) {
      const deleteParams = {
        Bucket: process.env.AWS_BUCKET_NAME,
        Delete: {
          Objects: objects.Contents.map(obj => ({ Key: obj.Key }))
        }
      };
      await s3.deleteObjects(deleteParams).promise();
    }

    await Category.findByIdAndDelete(req.params.id);
    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router; 