FROM python:3.9-slim

# Set the working directory to the root of the app
WORKDIR /app

# Copy the requirements file and install dependencies
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the application code
COPY . .

# Hugging Face Spaces exposes port 7860 by default
EXPOSE 7860

# Set the working directory to the backend so the paths resolve correctly
WORKDIR /app/backend

# Start the FastAPI server
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
