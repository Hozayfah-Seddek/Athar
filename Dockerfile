# Stage 1: Build Angular 22 production bundle
FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN CI=true npx ng build --configuration production

# Stage 2: Package Spring Boot 4 JAR (Java 25) with embedded SPA static assets
FROM eclipse-temurin:25-jdk AS backend-build
WORKDIR /backend
COPY backend/.mvn ./.mvn
COPY backend/mvnw backend/pom.xml ./
RUN chmod +x ./mvnw
COPY backend/src ./src
COPY --from=frontend-build /frontend/dist/athar/browser/ ./src/main/resources/static/
RUN ./mvnw -DskipTests package

# Stage 3: Minimal JRE 25 runtime
FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=backend-build /backend/target/athar-0.0.1-SNAPSHOT.jar /app/athar.jar
EXPOSE 8080
ENTRYPOINT ["java", "-Xms128m", "-Xmx512m", "-jar", "/app/athar.jar"]
