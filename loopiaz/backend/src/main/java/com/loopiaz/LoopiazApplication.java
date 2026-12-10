package com.loopiaz;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@SpringBootApplication
@EnableAsync
@EnableScheduling
public class LoopiazApplication {

    public static void main(String[] args) {
        SpringApplication.run(LoopiazApplication.class, args);
        System.out.println("=================================================");
        System.out.println("🚀 Loopiaz Spring Boot API is running on port 8080");
        System.out.println("👉 API Docs / Endpoints: http://localhost:8080/api/health");
        System.out.println("👉 H2 Database Console: http://localhost:8080/h2-console");
        System.out.println("=================================================");
    }

    @Bean(name = "emailTaskExecutor")
    public TaskExecutor emailTaskExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(6);
        executor.setQueueCapacity(200);
        executor.setThreadNamePrefix("loopiaz-mail-");
        executor.initialize();
        return executor;
    }
}
